// Writes a route per page under src/app/(docs)/docs/<id>/ and examples/<id>/, from content/; the routes are generated, not committed.
import { writeRoutes } from "@brianhung/docs-ui/routes";

writeRoutes(new URL("..", import.meta.url), { app: "src/app/(docs)", sections: { docs: "docRoute", examples: "exampleRoute" } });
