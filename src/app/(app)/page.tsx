import { PageHeader } from "@/components/page/page-header";
import { getCurrentUser, isStaff } from "@/lib/auth";
import { MyJobs } from "./my-jobs";
import { TodayBoard } from "./today-board";

/** Role-based home: the "Today" board for Admin/Office, "My Jobs" for Field. */
export default async function HomePage() {
  const user = await getCurrentUser();
  const firstName = user.full_name.split(" ")[0];

  if (isStaff(user.role)) {
    return (
      <>
        <PageHeader title="Today" description={`Welcome back, ${firstName}.`} />
        <TodayBoard />
      </>
    );
  }

  return (
    <>
      <PageHeader title="My Jobs" description={`Hi, ${firstName}.`} />
      <MyJobs user={user} />
    </>
  );
}
