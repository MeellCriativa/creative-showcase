/**
 * The first product image is the cover used by cards and product previews.
 * Move an existing image to the front without changing the other images'
 * relative order.
 */
export function selectProductCover(images: string[], selectedUrl: string): string[] {
  const selectedIndex = images.indexOf(selectedUrl);
  if (selectedIndex < 0 || selectedIndex === 0) return images;

  return [selectedUrl, ...images.filter((_, index) => index !== selectedIndex)];
}
