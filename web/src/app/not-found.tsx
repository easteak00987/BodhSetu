import Link from "next/link";

export default function NotFound() {
  return (
    <div className="empty">
      <h1>This page does not exist</h1>
      <Link href="/library">Go to your lectures</Link>
    </div>
  );
}
