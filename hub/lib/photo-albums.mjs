export const photoAlbumKey = (name) => name.trim().toLowerCase();

export function photoAlbums(photos) {
  const grouped = new Map();
  for (const photo of photos) {
    const key = photoAlbumKey(photo.album);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(photo);
  }
  return [...grouped.values()]
    .map((group) => {
      const images = [...group].sort(
        (a, b) => Number(Boolean(b.cover)) - Number(Boolean(a.cover)),
      );
      const dates = images
        .map((photo) => photo.takenOn)
        .filter(Boolean)
        .sort();
      const anchor =
        "album-" +
        group.reduce(
          (min, photo) => (photo.id < min ? photo.id : min),
          group[0].id,
        );
      const album = images[0].album;
      return {
        key: photoAlbumKey(album),
        album,
        anchor,
        first: dates[0],
        last: dates.at(-1),
        images: images.map((photo, index) => ({
          ...photo,
          album,
          albumAnchor: anchor,
          alt:
            photo.caption?.trim() ||
            `Photo ${index + 1} of ${images.length} from ${album}`,
        })),
      };
    })
    .sort(
      (a, b) =>
        (b.last || "").localeCompare(a.last || "") ||
        a.album.localeCompare(b.album),
    );
}
