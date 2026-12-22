import Dashboard from "../../student/Dashboard";
import { initialWeather } from "../../student/weather-server";

export default async function MoleThemePage() {
  return <Dashboard mole initialWeather={await initialWeather()} />;
}
