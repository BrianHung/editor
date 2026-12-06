// `import text from "./file.tsx?raw"`: the file's text, as Vite's `?raw` gives it, for View Code.
module.exports = function raw(source) {
  return `export default ${JSON.stringify(source)};`;
};
