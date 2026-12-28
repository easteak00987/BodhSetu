import { LectureView } from "@/components/LectureView";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <LectureView id={(await params).id} />;
}
