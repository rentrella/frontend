import Dashboard from "../student/Dashboard";
import { initialHome } from "../student/home-server";

export default async function MainPage() {
  const { weather, rental, inventory } = await initialHome();
  return <Dashboard initialWeather={weather} initialRental={rental} initialInventory={inventory} />;
}
