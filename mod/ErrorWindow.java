package cubixbuild.mixin;

import com.mojang.blaze3d.platform.MessageBox;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** The game shows some errors in a window and waits for a click. Nobody is there to click, so this only reports them. */
@Mixin(MessageBox.class)
public class ErrorWindow {
	@Inject(method = "error", at = @At("HEAD"), cancellable = true)
	private static void report(String message, CallbackInfo info) {
		System.out.println("CUBIXBUILD error " + message.replaceAll("\\s+", " "));
		info.cancel();
	}
}
