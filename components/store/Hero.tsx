import Link from "next/link";
import type { ConfiguracionTienda } from "@/types/catalogo";
import { hrefInternoSeguro } from "@/utils/enlaces-seguros";
import { IlustracionesHero } from "./IlustracionesHero";

/** Hero con el degradado de marca. Título, subtítulo y botón salen de la configuración (`settings`). */
export function Hero({ config }: { config: ConfiguracionTienda }) {
  return (
    <section className="relative overflow-hidden bg-hero-gradient text-primary-foreground">
      <IlustracionesHero />
      <div className="relative mx-auto flex max-w-7xl flex-col items-stretch justify-center gap-3 px-4 py-7 sm:min-h-64 sm:items-start sm:gap-4 sm:py-14 md:min-h-80">
        <h1 className="font-heading text-3xl font-bold sm:text-4xl md:text-6xl">{config.hero_title}</h1>
        <p className="max-w-xl text-base sm:text-lg md:text-xl">{config.hero_subtitle}</p>
        <Link
          href={hrefInternoSeguro(config.hero_button_href, "/tienda")}
          className="rounded-lg bg-primary-foreground px-6 py-3 text-center font-semibold text-primary hover:opacity-90"
        >
          {config.hero_button_text}
        </Link>
      </div>
    </section>
  );
}
