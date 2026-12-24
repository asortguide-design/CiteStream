import { isLogo } from "@workspace/lib/agency/look";

/** Twice the size it is shown at, so it stays sharp on phones and on paper. */
const MAX_WIDTH = 480;
const MAX_HEIGHT = 160;

/** Not a blob: address, which the site's content security policy blocks. */
const dataAddress = (file: File) =>
	new Promise<string>((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result));
		reader.onerror = () => reject(reader.error);
		reader.readAsDataURL(file);
	});

/**
 * Redraws the picked file as a small PNG. That drops anything hidden in the file, such as where a
 * photo was taken or a script in an SVG. Null when the browser can't read it as a picture.
 */
export async function logoFromFile(file: File): Promise<string | null> {
	try {
		const image = new Image();
		image.src = await dataAddress(file);
		await image.decode();
		const scale = Math.min(1, MAX_WIDTH / image.naturalWidth, MAX_HEIGHT / image.naturalHeight);
		const canvas = document.createElement("canvas");
		canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
		canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
		canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
		const logo = canvas.toDataURL("image/png");
		return isLogo(logo) ? logo : null;
	} catch {
		return null;
	}
}
