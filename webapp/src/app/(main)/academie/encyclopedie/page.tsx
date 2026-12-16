import { redirect } from "next/navigation";

// The three help pages became one: old links and bookmarks still land on theirs.
export default function Page() {
  redirect("/academie#encyclopedie");
}
