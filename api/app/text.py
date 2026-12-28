import unicodedata

import regex


def normalise(text: str) -> str:
    """NFC, with runs of white space joined. Use before saving, comparing or searching."""
    return " ".join(unicodedata.normalize("NFC", text).split())


def visible_length(text: str) -> int:
    """Number of characters a reader sees. A Bangla conjunct such as ক্ষ counts as one."""
    return len(regex.findall(r"\X", text))
