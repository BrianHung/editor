import { mount } from "../frame";
import { Hero } from "./hero";

mount(
  <div className="flex flex-col gap-6">
    <h1 className="text-2xl font-semibold tracking-tight">Looks</h1>
    <Hero />
  </div>,
);
