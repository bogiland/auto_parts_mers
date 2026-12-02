export type BuyoutInput = { make: string; model: string; year: number; running: string; damage: string; location: string; photos: string[] };
export function buyoutInput(body: Record<string, unknown>): BuyoutInput {
  const field = (key: string, max: number) => {
    const value = typeof body[key] === "string" ? body[key].trim() : "";
    if (!value || value.length > max) throw new Error("Заполните марку, модель, повреждения и место, где стоит автомобиль.");
    return value;
  };
  const year = Number(body.year);
  if (!Number.isInteger(year) || year < 1900 || year > new Date().getFullYear() + 1) throw new Error("Проверьте год выпуска автомобиля.");
  if (!["yes", "no", "unknown"].includes(String(body.running))) throw new Error("Укажите, на ходу ли автомобиль.");
  const photos = body.photos ?? [];
  if (!Array.isArray(photos) || photos.length > 5 || photos.some((photo) => typeof photo !== "string" || photo.length > 1100000 || !/^data:image\/(jpeg|png|webp);base64,/.test(photo))) throw new Error("Добавьте до пяти фотографий в формате JPG, PNG или WebP.");
  return { make: field("make", 80), model: field("model", 100), year, running: String(body.running), damage: field("damage", 1000), location: field("location", 300), photos };
}
