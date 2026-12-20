import Dashboard from "../student/Dashboard";

export default async function MyPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const section = tab === "alerts" || tab === "history" ? tab : "profile";
  return <Dashboard key={section} account tab={section} />;
}
