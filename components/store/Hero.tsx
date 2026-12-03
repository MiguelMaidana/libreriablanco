import Link from "next/link";
import type { ConfiguracionTienda } from "@/types/catalogo";
import { hrefInternoSeguro } from "@/utils/enlaces-seguros";
import { IlustracionesHero } from "./IlustracionesHero";

/** Hero con el degradado de marca. Título, subtítulo y botón salen de la configuración (`settings`). */
export function Hero({ config }: { config: ConfiguracionTienda }) {
  return (
    <section className="relative overflow-hidden bg-hero-gradient text-primary-foreground">
      <IlustracionesHero />
      <div className="relative mx-auto flex min-h-64 max-w-6xl flex-col items-start justify-center gap-4 px-4 py-14 md:min-h-80">
        <h1 className="font-heading text-4xl font-bold md:text-6xl">{config.hero_title}</h1>
        <p className="max-w-xl text-lg md:text-xl">{config.hero_subtitle}</p>
        <Link
          href={hrefInternoSeguro(config.hero_button_href, "/tienda")}
          className="rounded-lg bg-primary-foreground px-6 py-3 font-semibold text-primary hover:opacity-90"
        >
          {config.hero_button_text}
        </Link>
      </div>
    </section>
  );
}
