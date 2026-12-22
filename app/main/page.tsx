import Dashboard from "../student/Dashboard";
import { initialHome } from "../student/home-server";

export default async function MainPage() {
  const { weather, rental } = await initialHome();
  return <Dashboard initialWeather={weather} initialRental={rental} />;
}
