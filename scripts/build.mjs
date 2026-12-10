import { build } from "esbuild";
const wpReact = {
  name: "wordpress-react",
  setup(b) {
    b.onResolve(
      { filter: /^react(?:-dom)?(?:\/(?:client|jsx-runtime))?$/ },
      (args) => ({ path: args.path, namespace: "wordpress-core" }),
    );
    b.onLoad({ filter: /.*/, namespace: "wordpress-core" }, ({ path }) => ({
      contents:
        path === "react"
          ? "module.exports = globalThis.React;"
          : path === "react/jsx-runtime"
            ? `const R = globalThis.React;
// WordPress 6.2 lacks the JSX runtime handle. Adapt JSX calls to the core React API.
const element = (type, props, key) => R.createElement(type, key === undefined ? props : {...props,key});
module.exports = globalThis.ReactJSXRuntime || {jsx:element,jsxs:element,Fragment:R.Fragment};`
            : "module.exports = globalThis.ReactDOM;",
    }));
  },
};
const result = await build({
  entryPoints: ["src/app.jsx"],
  bundle: true,
  minifyWhitespace: true, minifySyntax: true, minifyIdentifiers: false,
  outfile: "assets/app.js",
  loader: { ".html": "text" },
  plugins: [wpReact],
  metafile: true,
});
if (
  Object.keys(result.metafile.inputs).some((p) =>
    /node_modules\/(react|react-dom|scheduler)\//.test(p),
  )
)
  throw Error("Core React must not be bundled");
