// Two original monochrome illustrations. Their pixels live in the local profile only after confirmation.
const frame = (drawing: string) =>
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">' +
      drawing +
      "</svg>",
  );
export const gallery = [
  {
    name: "小猫",
    image: frame(
      '<rect width="512" height="512" fill="#e4e4e4"/><path d="M60 512 Q75 422 149 403 C52 371 55 278 90 214 L102 87 Q107 64 130 79 L209 143 Q257 135 304 145 L385 80 Q409 67 410 89 L425 212 C463 301 455 368 362 404 Q435 424 452 512" stroke="#151515" stroke-linejoin="round" stroke-width="13" fill="white"/><path d="M89 210 L102 87 Q107 64 130 79 L209 143 Q184 222 89 210" fill="#181818"/><path d="M307 144 L386 80 Q409 67 410 89 L425 212 Q340 227 307 144" fill="#181818"/><g fill="#181818"><ellipse cx="177" cy="278" rx="15" ry="21"/><ellipse cx="335" cy="278" rx="15" ry="21"/><path d="M239 305 Q256 297 273 305 Q256 338 239 305"/></g><path d="M256 319 Q231 344 210 321 M256 319 Q281 344 302 321 M83 316 L39 307 M85 335 L40 345 M429 316 L473 307 M427 335 L472 345" stroke="#181818" stroke-width="10" stroke-linecap="round" fill="none"/>',
    ),
  },
  {
    name: "星环",
    image: frame(
      '<rect width="512" height="512" fill="#1e1e1e"/><g transform="rotate(-28 256 256)"><ellipse cx="256" cy="256" rx="224" ry="54" fill="none" stroke="#fff" stroke-width="11"/><circle cx="256" cy="256" r="137" fill="#f9f9f9"/><path d="M99 287 Q256 349 413 287" fill="none" stroke="#1e1e1e" stroke-width="28"/><path d="M51 278 Q256 350 461 278" fill="none" stroke="#fff" stroke-width="10"/></g><path fill="white" d="M356 45 L363 72 L389 79 L363 86 L356 113 L349 86 L322 79 L349 72Z"/><circle cx="95" cy="166" r="10" fill="#ddd"/><circle cx="395" cy="375" r="14" fill="white"/>',
    ),
  },
];
