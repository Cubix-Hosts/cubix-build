package cubixbuild.mixin;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Pseudo;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Iris moves water, leaves and clouds by the real clock. One picture can take seconds, so this gives it the film's. */
@Pseudo
@Mixin(targets = "net.irisshaders.iris.uniforms.SystemTimeUniforms$Timer", remap = false)
public class ShaderClock {
	@Shadow
	private float frameTimeCounter;
	@Shadow
	private float lastFrameTime;

	@Inject(method = "beginFrame", at = @At("RETURN"), remap = false)
	private void useFilmTime(long now, CallbackInfo info) {
		frameTimeCounter = Float.parseFloat(System.getProperty("cubixbuild.seconds", "0"));
		lastFrameTime = 1f / 30;
	}
}
