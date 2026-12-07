import Link from "next/link";

export default function NotFound() {
  return (
    <>
      <h1 className="text-xl font-semibold">Page not found</h1>
      <Link href="/" className="underline">Back to Todo</Link>
    </>
  );
}
