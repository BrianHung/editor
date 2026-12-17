import { mount } from "../frame";
import { GalleryPage } from "./gallery";

mount(
  <div className="flex flex-col gap-6">
    <h1 className="text-2xl font-semibold tracking-tight">Gallery</h1>
    <GalleryPage />
  </div>,
  { wide: true },
);
