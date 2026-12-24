import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

// Chrome DevTools'un otomatik isteğini sessizce yanıtlar (yalnızca dev)
function ignoreChromeDevtoolsRequest(): Plugin {
  return {
    name: "ignore-chrome-devtools-request",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use(
        "/.well-known/appspecific/com.chrome.devtools.json",
        (_req, res) => {
          res.statusCode = 404;
          res.end();
        },
      );
    },
  };
}

export default defineConfig({
  plugins: [
    ignoreChromeDevtoolsRequest(),
    tailwindcss(),
    reactRouter(),
    tsconfigPaths(),
  ],
  define: {
    "process.env": {
      "import.meta.env.VITE_APP_API": JSON.stringify(process.env.VITE_APP_API),
      "import.meta.env.VITE_APP_API_BASE_CONTROLLER": JSON.stringify(process.env.VITE_APP_API_BASE_CONTROLLER),
      "import.meta.env.VITE_APP_API_USER_CONTROLLER": JSON.stringify(process.env.VITE_APP_API_USER_CONTROLLER),
      "import.meta.env.VITE_APP_API_STOCK_CONTROLLER": JSON.stringify(process.env.VITE_APP_API_STOCK_CONTROLLER),
      "import.meta.env.VITE_APP_API_FINANCE_CONTROLLER": JSON.stringify(process.env.VITE_APP_API_FINANCE_CONTROLLER),
      "import.meta.env.VITE_APP_API_FINANCE_MANAGEMENT_CONTROLLER": JSON.stringify(process.env.VITE_APP_API_FINANCE_MANAGEMENT_CONTROLLER),
      "import.meta.env.VITE_APP_API_VEHICLE_CONTROLLER": JSON.stringify(process.env.VITE_APP_API_VEHICLE_CONTROLLER),
      "import.meta.env.VITE_APP_API_OPENAPI_CONTROLLER": JSON.stringify(process.env.VITE_APP_API_OPENAPI_CONTROLLER),
      "import.meta.env.VITE_APP_IS_DEV": JSON.stringify(process.env.VITE_APP_IS_DEV),
      "import.meta.env.VITE_APP_VERSION": JSON.stringify(process.env.VITE_APP_VERSION),
      "import.meta.env.VITE_APP_API_LLM_CONTROLLER": JSON.stringify(process.env.VITE_APP_API_LLM_CONTROLLER),
    },
  },
});