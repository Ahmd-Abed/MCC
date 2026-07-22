import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { Shell } from "@/components/shell";

export default async function ApplicantLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "APPLICANT") redirect("/engineer");
  return (
    <Shell
      user={{ name: user.name, title: user.title, org: user.org?.name, role: user.role }}
    >
      {children}
    </Shell>
  );
}
