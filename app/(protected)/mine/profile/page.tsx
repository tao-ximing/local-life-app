import { redirect } from "next/navigation";

// Profile fields are now edited in place on the Mine page.
export default function ProfilePage() {
  redirect("/mine");
}
