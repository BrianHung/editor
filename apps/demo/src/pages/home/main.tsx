import { mount } from "../frame";
import { Hero } from "./hero";

// Room under the hero, where the docs site's home page has its prose: scrolled to a scene's last
// line, a menu there has the window below it to open into.
mount(
  <div className="flex flex-col gap-6 pb-[40vh]">
    <h1 className="text-2xl font-semibold tracking-tight">Editor Components</h1>
    <Hero />
  </div>,
);
