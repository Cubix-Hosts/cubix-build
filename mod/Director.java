package cubixbuild;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;

import com.mojang.brigadier.exceptions.CommandSyntaxException;

import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.gametest.v1.FabricClientGameTest;
import net.fabricmc.fabric.api.client.gametest.v1.context.ClientGameTestContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestSingleplayerContext;
import net.fabricmc.fabric.api.client.gametest.v1.screenshot.TestScreenshotOptions;
import net.minecraft.client.Minecraft;
import net.minecraft.commands.ParseContext;
import net.minecraft.server.MinecraftServer;
import net.minecraft.sounds.SoundSource;
import net.minecraft.world.phys.Vec3;

/** Runs commands.txt, moves the camera along frames.txt and saves one picture for each line of it. */
@SuppressWarnings("UnstableApiUsage")
public class Director implements FabricClientGameTest {
	private static final Path HOME = Path.of(System.getenv("CUBIXBUILD_DIR"));
	private static final String SHADERS = System.getenv("CUBIXBUILD_SHADERS");
	private static final String SHADER_SETTINGS = System.getenv().getOrDefault("CUBIXBUILD_SHADER_SETTINGS", "");
	private static final String TEXTURES = System.getenv("CUBIXBUILD_TEXTURES");
	private static final int WIDTH = Integer.parseInt(System.getenv("CUBIXBUILD_WIDTH"));
	private static final int HEIGHT = Integer.parseInt(System.getenv("CUBIXBUILD_HEIGHT"));
	private static final int VIEW = Integer.parseInt(System.getenv("CUBIXBUILD_VIEW"));
	private static final int FPS = 30;
	private static final int SETTLE_TICKS = 60;
	private static final int TEXTURE_TICKS = 20 * 60 * 3;
	private static final int ALIVE_MS = 10_000;

	private record Frame(String picture, boolean settles, int commands, double ticksPerSecond, String seconds, double[] camera) {}

	private int ran = 0;
	private long saidAlive = 0;

	@Override
	public void runTest(ClientGameTestContext context) {
		List<String> commands = lines("commands.txt");
		List<Frame> frames = lines("frames.txt").stream().map(Director::parse).toList();
		ClientTickEvents.END_CLIENT_TICK.register(client -> sayAlive());
		context.getInput().resizeWindow(WIDTH, HEIGHT);
		context.runOnClient(client -> {
			client.options.vignette().set(false);
			client.options.renderDistance().set(VIEW);
			client.options.getSoundSourceOptionInstance(SoundSource.MASTER).set(0.0);
		});
		if (TEXTURES != null) for (String pack : TEXTURES.split(File.pathSeparator)) useTextures(context, Path.of(pack));
		if (SHADERS != null) context.runOnClient(client -> {
			Shaders.keepSkyColors(client);
			Shaders.use(Path.of(SHADERS));
		});
		try (TestSingleplayerContext game = context.worldBuilder().create()) {
			game.getServer().runOnServer(server -> check(server, commands));
			game.getServer().runCommand("gamerule send_command_feedback false");
			game.getServer().runCommand("gamemode spectator @a");
			film(context, game, commands, frames);
			System.out.println("CUBIXBUILD done");
		}
	}

	/** The tool stops a game that is silent for too long, and one picture can take minutes on a slow machine. */
	private void sayAlive() {
		long now = System.currentTimeMillis();
		if (now - saidAlive < ALIVE_MS) return;
		saidAlive = now;
		System.out.println("CUBIXBUILD alive");
	}

	private static void useTextures(ClientGameTestContext context, Path pack) {
		String id = "file/" + pack.getFileName();
		List<CompletableFuture<Void>> loading = new ArrayList<>();
		context.runOnClient(client -> {
			Path folder = client.getResourcePackDirectory();
			try {
				Files.createDirectories(folder);
				Files.copy(pack, folder.resolve(pack.getFileName()), StandardCopyOption.REPLACE_EXISTING);
			} catch (IOException error) {
				throw new RuntimeException(error);
			}
			var packs = client.getResourcePackRepository();
			packs.reload();
			if (!packs.isAvailable(id)) throw new IllegalStateException("The game cannot read the texture pack " + pack);
			packs.addPack(id);
			loading.add(client.reloadResourcePacks());
		});
		context.waitFor(client -> loading.getFirst().isDone(), TEXTURE_TICKS);
		context.waitTicks(SETTLE_TICKS);
		context.runOnClient(client -> {
			loading.getFirst().join();
			if (!client.getResourcePackRepository().getSelectedIds().contains(id))
				throw new IllegalStateException("The game refused the texture pack " + pack);
		});
	}

	private void film(ClientGameTestContext context, TestSingleplayerContext game, List<String> commands, List<Frame> frames) {
		long began = System.currentTimeMillis();
		double carry = 0;
		for (int i = 0; i < frames.size(); i++) {
			Frame frame = frames.get(i);
			System.setProperty("cubixbuild.seconds", frame.seconds);
			if (frame.settles) {
				context.runOnClient(client -> look(client, frame.camera));
				if (i == 0) context.waitTicks(SETTLE_TICKS);
				game.getServer().runOnServer(server -> run(server, commands, frame.commands));
				context.waitTicks(SETTLE_TICKS);
				carry = 0;
			} else {
				game.getServer().runOnServer(server -> run(server, commands, frame.commands));
				for (carry += frame.ticksPerSecond / FPS; carry >= 1; carry--) context.waitTick();
			}
			context.runOnClient(client -> look(client, frame.camera));
			context.takeScreenshot(TestScreenshotOptions.of(frame.picture).disableCounterPrefix()
				.withDeltaTicks((float) carry).withDestinationDir(HOME.resolve("pictures")));
			if (SHADERS != null && i == 0) context.runOnClient(client -> Shaders.checkClock(Float.parseFloat(frame.seconds)));
			double tick = game.getServer().computeOnServer(server -> server.getAverageTickTimeNanos() / 1_000_000.0);
			System.out.printf("CUBIXBUILD picture %d of %d, tick %.1f ms, %d s%n", i + 1, frames.size(), tick,
				(System.currentTimeMillis() - began) / 1000);
		}
	}

	/** Reads every command before the first picture, so a wrong block name costs seconds and not a whole run. */
	private static void check(MinecraftServer server, List<String> commands) {
		var source = server.createCommandSourceStack();
		Map<String, String> wrong = new LinkedHashMap<>();
		for (String command : commands) {
			try {
				server.getCommands().parseBox().parse(command, ParseContext.of(source)).unpack();
			} catch (CommandSyntaxException error) {
				wrong.putIfAbsent(error.getMessage().replaceAll(" at position \\d+.*", ""), command);
			}
		}
		if (wrong.isEmpty()) return;
		wrong.forEach((message, command) -> System.out.println("CUBIXBUILD wrong " + command + " -> " + message));
		throw new IllegalArgumentException(wrong.size() + " kinds of wrong commands");
	}

	private void run(MinecraftServer server, List<String> commands, int until) {
		var source = server.createCommandSourceStack().withSuppressedOutput();
		for (; ran < until; ran++) server.getCommands().performPrefixedCommand(source, commands.get(ran));
	}

	private static void look(Minecraft client, double[] at) {
		client.player.setDeltaMovement(Vec3.ZERO);
		client.player.snapTo(at[0], at[1] - client.player.getEyeHeight(), at[2], (float) at[3], (float) at[4]);
		client.player.setOldPosAndRot();
	}

	private static Frame parse(String line) {
		String[] part = line.split(" ");
		double[] camera = new double[5];
		for (int i = 0; i < 5; i++) camera[i] = Double.parseDouble(part[5 + i]);
		return new Frame(part[0], part[1].equals("1"), Integer.parseInt(part[2]), Double.parseDouble(part[3]), part[4], camera);
	}

	private static List<String> lines(String name) {
		try {
			return Files.readAllLines(HOME.resolve(name)).stream().filter(line -> !line.isBlank()).toList();
		} catch (IOException error) {
			throw new RuntimeException(error);
		}
	}

	/** Iris is not there when a film turns shaders off, so this asks for it by name. */
	private static final class Shaders {
		static void use(Path pack) {
			try {
				Class<?> iris = Class.forName("net.irisshaders.iris.Iris");
				Path folder = (Path) iris.getMethod("getShaderpacksDirectory").invoke(null);
				String name = pack.getFileName().toString();
				Files.createDirectories(folder);
				Files.copy(pack, folder.resolve(name), StandardCopyOption.REPLACE_EXISTING);
				Files.writeString(folder.resolve(name + ".txt"), SHADER_SETTINGS);
				Object config = iris.getMethod("getIrisConfig").invoke(null);
				config.getClass().getMethod("setShaderPackName", String.class).invoke(config, name);
				config.getClass().getMethod("setShadersEnabled", boolean.class).invoke(config, true);
				config.getClass().getMethod("save").invoke(config);
				iris.getMethod("reload").invoke(null);
				if (!name.equals(iris.getMethod("getCurrentPackName").invoke(null)))
					throw new IllegalStateException("Iris could not load " + name);
			} catch (ReflectiveOperationException | IOException error) {
				throw new RuntimeException(error);
			}
		}

		/** Nuit draws in the sky step of a shader pack, which often repaints it. The glint step shows a picture as it is. */
		static void keepSkyColors(Minecraft client) {
			try {
				var program = Class.forName("me.flashyreese.mods.nuit.IrisCompat").getDeclaredField("skyTexturedProgram");
				program.setAccessible(true);
				program.set(null, Class.forName("net.irisshaders.iris.api.v0.IrisProgram").getField("ARMOR_GLINT").get(null));
				client.options.glintStrength().set(1.0);
			} catch (ClassNotFoundException noSkyMod) {
				return;
			} catch (ReflectiveOperationException error) {
				throw new RuntimeException(error);
			}
		}

		static void checkClock(float expected) {
			try {
				Object timer = Class.forName("net.irisshaders.iris.uniforms.SystemTimeUniforms").getField("TIMER").get(null);
				float seconds = (float) timer.getClass().getMethod("getFrameTimeCounter").invoke(timer);
				if (Math.abs(seconds - expected) > 0.001)
					throw new IllegalStateException("The shaders do not follow the film's clock, so water would jump");
			} catch (ReflectiveOperationException error) {
				throw new RuntimeException(error);
			}
		}
	}
}
