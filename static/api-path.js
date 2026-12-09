/* Namespaces browser requests under the directory serving the application. */
const baofenApiHref = (() => {
  if (!/^https?:$/.test(location.protocol)) return path => path;
  const root = new URL(".", document.baseURI);
  if (root.pathname === "/") return path => path;
  const convert = path => typeof path === "string" && /^\/(api|static)\//.test(path) ? root.pathname + path.slice(1) : path;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input, init) => nativeFetch(convert(input), init);
  return convert;
})();
