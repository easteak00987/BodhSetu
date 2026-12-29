"""Course words: the technical terms a teacher uses, given to the speech service as hints."""

import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import AfterValidator, BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession
from sqlalchemy.orm import selectinload

from app import slides
from app.db import Session
from app.lectures import UserId, get_course
from app.models import Course, GlossaryTerm
from app.text import normalise

router = APIRouter(prefix="/api/courses")

MAX_TERMS = 100  # OpenAI advises sending only relevant words
MAX_SLIDES_MB = 25


def _word(value: str) -> str:
    value = normalise(value)
    if not 1 <= len(value) <= 80:
        raise ValueError("Use 1 to 80 characters for a word")
    if "<" in value or ">" in value:
        raise ValueError("A word cannot contain < or >")
    return value


def _name(value: str) -> str:
    value = normalise(value)
    if not 1 <= len(value) <= 100:
        raise ValueError("Use 1 to 100 characters")
    return value


Word = Annotated[str, AfterValidator(_word)]


class TermIn(BaseModel):
    term: Word
    other_spellings: list[Word] = Field(default=[], max_length=10)


class TermsIn(BaseModel):
    terms: list[TermIn] = Field(min_length=1, max_length=MAX_TERMS)
    source: Literal["student", "slides"] = "student"


class TermOut(BaseModel):
    id: uuid.UUID
    term: str
    other_spellings: list[str]
    source: Literal["student", "slides"]


class CourseIn(BaseModel):
    name: Annotated[str, AfterValidator(_name)]


class CourseOut(BaseModel):
    id: uuid.UUID
    name: str
    terms: list[TermOut]


def _find(db: DbSession, user_id: uuid.UUID, course_id: uuid.UUID) -> Course:
    course = db.scalar(select(Course).where(Course.id == course_id, Course.user_id == user_id))
    if course is None:
        raise HTTPException(404, "This course does not exist.")
    return course


def _out(course: Course) -> CourseOut:
    return CourseOut(
        id=course.id,
        name=course.name,
        terms=[
            TermOut(
                id=t.id,
                term=t.term,
                other_spellings=t.other_spellings,
                source=t.source,  # type: ignore[arg-type]
            )
            for t in sorted(course.terms, key=lambda t: t.term.casefold())
        ],
    )


@router.get("")
def list_courses(user_id: UserId) -> list[CourseOut]:
    with Session() as db:
        courses = db.scalars(
            select(Course)
            .where(Course.user_id == user_id)
            .options(selectinload(Course.terms))
            .order_by(Course.name)
        )
        return [_out(course) for course in courses]


@router.post("", status_code=201)
def add_course(course: CourseIn, user_id: UserId) -> CourseOut:
    """A course that already exists is returned as it is."""
    with Session.begin() as db:
        found = get_course(db, user_id, course.name)
        assert found
        db.flush()
        return _out(found)


@router.post("/{course_id}/terms", status_code=201)
def add_terms(course_id: uuid.UUID, new: TermsIn, user_id: UserId) -> CourseOut:
    """Adding a word again updates its other spellings."""
    with Session.begin() as db:
        course = _find(db, user_id, course_id)
        known = {t.term.casefold(): t for t in course.terms}
        for item in new.terms:
            if old := known.get(item.term.casefold()):
                spellings = [*old.other_spellings, *item.other_spellings]
                old.other_spellings = list(dict.fromkeys(spellings))[:10]
                continue
            term = GlossaryTerm(
                id=uuid.uuid4(),
                user_id=user_id,
                term=item.term,
                other_spellings=item.other_spellings,
                source=new.source,
            )
            known[item.term.casefold()] = term
            course.terms.append(term)
        if len(course.terms) > MAX_TERMS:
            raise HTTPException(
                422, f"A course can have {MAX_TERMS} words. Keep the ones that are hard to hear."
            )
        return _out(course)


@router.delete("/{course_id}/terms/{term_id}", status_code=204)
def delete_term(course_id: uuid.UUID, term_id: uuid.UUID, user_id: UserId) -> None:
    with Session.begin() as db:
        for term in _find(db, user_id, course_id).terms:
            if term.id == term_id:
                db.delete(term)
                return
    raise HTTPException(404, "This word does not exist.")


@router.post("/{course_id}/slides")
async def read_slides(course_id: uuid.UUID, request: Request, user_id: UserId) -> list[str]:
    """Words found in a slide PDF (the raw request body). Nothing is saved: the student picks."""
    data = bytearray()
    async for chunk in request.stream():
        data += chunk
        if len(data) > MAX_SLIDES_MB * 1024 * 1024:
            raise HTTPException(413, f"These slides are larger than {MAX_SLIDES_MB} MB.")

    def find() -> list[str]:
        with Session() as db:
            known = {t.term.casefold() for t in _find(db, user_id, course_id).terms}
        if not data.startswith(b"%PDF"):
            raise HTTPException(422, "This is not a PDF file.")
        try:
            words = slides.candidates(slides.read_text(bytes(data)))
        except slides.SlidesError as error:
            raise HTTPException(422, str(error)) from error
        return [word for word in words if word.casefold() not in known]

    return await run_in_threadpool(find)
