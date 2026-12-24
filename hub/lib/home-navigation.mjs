export function readHomeSections(main) {
  return [...main.querySelectorAll("[data-home-nav]")].map((section) => ({
    id: section.getAttribute("id"),
    name: section.getAttribute("data-home-nav"),
  }));
}

export function homeSectionHref(id, yearQuery = "") {
  return "/" + yearQuery + "#" + encodeURIComponent(id);
}
