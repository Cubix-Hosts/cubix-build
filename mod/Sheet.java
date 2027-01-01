import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.File;
import javax.imageio.ImageIO;

/** Usage: java Sheet.java sheet.jpg picture.png ... */
class Sheet {
	public static void main(String[] args) throws Exception {
		int count = args.length - 1;
		BufferedImage first = ImageIO.read(new File(args[1]));
		boolean wide = first.getWidth() > first.getHeight();
		int columns = Math.min(count, wide ? (count == 4 ? 2 : 3) : 6);
		int width = wide ? 800 : 400;
		int height = Math.round(width * (float) first.getHeight() / first.getWidth());
		int rows = (count + columns - 1) / columns;
		BufferedImage sheet = new BufferedImage(columns * width, rows * height, BufferedImage.TYPE_INT_RGB);
		Graphics2D graphics = sheet.createGraphics();
		graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
		for (int i = 0; i < count; i++) {
			BufferedImage picture = ImageIO.read(new File(args[i + 1]));
			graphics.drawImage(picture, i % columns * width, i / columns * height, width, height, null);
		}
		graphics.dispose();
		ImageIO.write(sheet, "jpg", new File(args[0]));
	}
}
