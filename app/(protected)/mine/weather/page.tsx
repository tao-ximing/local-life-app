import { TopBar } from "@/components/ui";
import { WeatherLocationPicker } from "@/components/weather-location-picker";
import { getMessages } from "@/lib/i18n";
import { getLanguage } from "@/lib/server/i18n";
import { getWeatherLocation } from "@/lib/server/weather";

export default async function WeatherLocationPage() {
  const lang = await getLanguage();
  const messages = getMessages(lang);

  return (
    <>
      <TopBar title={messages.weather.title} subtitle={messages.weather.description} backHref="/mine" backLabel={messages.meta.back} />
      <WeatherLocationPicker current={await getWeatherLocation()} />
    </>
  );
}
