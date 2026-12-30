import { defineConfig, type Plugin } from "vite";
import solid from "vite-plugin-solid";
import { VitePWA } from "vite-plugin-pwa";
import { carregarModelos } from "./ferramentas/modelos";

const ID = "virtual:modelos";

/** Compila conteudo/**\/*.yaml em um módulo JS validado (erro de modelo = erro de build). */
function modelos(): Plugin {
  return {
    name: "evolucionador-modelos",
    resolveId: (id) => (id === ID ? "\0" + ID : undefined),
    load(id) {
      if (id !== "\0" + ID) return;
      const { modelos, arquivos } = carregarModelos("conteudo");
      arquivos.forEach((a) => this.addWatchFile(a));
      return `export default ${JSON.stringify(modelos)};`;
    },
    handleHotUpdate({ file, server }) {
      if (file.includes("/conteudo/") && file.endsWith(".yaml")) {
        const m = server.moduleGraph.getModuleById("\0" + ID);
        if (m) server.moduleGraph.invalidateModule(m);
        server.ws.send({ type: "full-reload" });
      }
    },
  };
}

export default defineConfig({
  base: process.env.BASE ?? "/",
  plugins: [
    modelos(),
    solid(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icone.svg"],
      workbox: { globPatterns: ["**/*.{js,css,html,svg,wasm,woff2}"], maximumFileSizeToCacheInBytes: 5_000_000 },
      manifest: {
        name: "Evolucionador",
        short_name: "Evolucionador",
        description: "Evoluções, descrições cirúrgicas e receitas de ortopedia em segundos.",
        lang: "pt-BR",
        theme_color: "#0b1016",
        background_color: "#0b1016",
        display: "standalone",
        icons: [{ src: "icone.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" }],
      },
    }),
  ],
  build: { target: "es2022", chunkSizeWarningLimit: 800 },
});
