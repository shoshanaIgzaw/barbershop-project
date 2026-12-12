import { notFound } from "next/navigation";

/** Unknown addresses get the translated "not found" page. */
export default function UnknownPage() {
  notFound();
}
