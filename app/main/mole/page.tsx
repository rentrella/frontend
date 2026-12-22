import Dashboard from "../../student/Dashboard";
import { initialHome } from "../../student/home-server";

export default async function MoleThemePage() {
  const { weather, rental } = await initialHome();
  return <Dashboard mole initialWeather={weather} initialRental={rental} />;
}
