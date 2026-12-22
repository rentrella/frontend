import Dashboard from "../student/Dashboard";
import { initialWeather } from "../student/weather-server";

export default async function MainPage() {
  return <Dashboard initialWeather={await initialWeather()} />;
}
