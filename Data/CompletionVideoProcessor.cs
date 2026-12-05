using System.Diagnostics;
using System.Globalization;
using System.Text.Json;

namespace tts.Data;

public static class CompletionVideoProcessor
{
    public const long MaxUploadBytes = 200L * 1024 * 1024;
    public const int MaxSeconds = 300;
    private static readonly SemaphoreSlim Gate = new(1, 1);
    public static bool ValidDuration(double duration) => double.IsFinite(duration) && duration > 0 && duration <= MaxSeconds + .5;
    public static async Task<byte[]> ConvertAsync(IFormFile upload, CancellationToken ct, Func<string, string[], CancellationToken, Task<string>>? runner = null)
    {
        if (upload.Length <= 0 || upload.Length > MaxUploadBytes) throw new VideoException("Choose a video up to 5 minutes and 200 MB.");
        if (!await Gate.WaitAsync(0, ct)) throw new VideoException("Another video is being processed. Please try again shortly.");
        var directory = Path.Combine(Path.GetTempPath(), "tts-completion-" + Guid.NewGuid().ToString("N"));
        try {
            Directory.CreateDirectory(directory);
            var input = Path.Combine(directory, "input.video"); var output = Path.Combine(directory, "output.mp4");
            await using (var file = File.Create(input)) await upload.CopyToAsync(file, ct);
            var execute = runner ?? Run;
            var info = await execute("ffprobe", ["-v", "error", "-protocol_whitelist", "file,pipe", "-format_whitelist", "mov,matroska,webm,avi,mpegts,ogg", "-show_entries", "format=duration:stream=codec_type", "-of", "json", input], ct);
            using var probe = JsonDocument.Parse(info);
            if (!probe.RootElement.GetProperty("streams").EnumerateArray().Any(s => s.GetProperty("codec_type").GetString() == "video") ||
                !double.TryParse(probe.RootElement.GetProperty("format").GetProperty("duration").GetString(), NumberStyles.Float, CultureInfo.InvariantCulture, out var seconds) || !ValidDuration(seconds))
                throw new VideoException("Choose a readable video no longer than 5 minutes.");
            // Fit the protected output in the existing 10 MB evidence storage limit.
            var bitrate = Math.Clamp((int)((CompletionMedia.MaxBytes - 600_000) * 8 / Math.Max(seconds, 1) / 1000) - 40, 180, 1400);
            await execute("ffmpeg", ["-nostdin", "-v", "error", "-y", "-threads", "1", "-protocol_whitelist", "file,pipe", "-format_whitelist", "mov,matroska,webm,avi,mpegts,ogg", "-i", input,
                "-map", "0:v:0", "-map", "0:a:0?", "-vf", "scale=854:480:force_original_aspect_ratio=decrease:force_divisible_by=2",
                "-r", "20", "-c:v", "libx264", "-threads", "1", "-preset", "veryfast", "-b:v", bitrate + "k", "-maxrate", bitrate + "k", "-bufsize", (bitrate * 2) + "k",
                "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "32k", "-ac", "1", "-movflags", "+faststart", "-map_metadata", "-1", output], ct);
            if (!File.Exists(output) || new FileInfo(output).Length > CompletionMedia.MaxBytes)
                throw new VideoException("This video could not be compressed enough. Choose a lower-resolution or shorter clip.");
            var bytes = await File.ReadAllBytesAsync(output, ct);
            if (CompletionMedia.VideoType(bytes) != "video/mp4") throw new VideoException("The converted video could not be read. Choose another clip.");
            return bytes;
        } catch (VideoException) { throw; }
          catch (Exception ex) when (ex is System.ComponentModel.Win32Exception or InvalidOperationException or JsonException or KeyNotFoundException or IOException or UnauthorizedAccessException) {
            throw new VideoException("Video processing is unavailable or this video format could not be read. Try another clip or finish without a video.");
        } finally {
            try { if (Directory.Exists(directory)) Directory.Delete(directory, true); } catch (IOException) { } catch (UnauthorizedAccessException) { }
            Gate.Release();
        }
    }
    private static async Task<string> Run(string executable, string[] args, CancellationToken ct)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct); timeout.CancelAfter(TimeSpan.FromMinutes(3));
        var start = new ProcessStartInfo(executable) { RedirectStandardOutput = true, RedirectStandardError = true, UseShellExecute = false, CreateNoWindow = true };
        foreach (var arg in args) start.ArgumentList.Add(arg);
        using var process = Process.Start(start) ?? throw new InvalidOperationException();
        var stdout = process.StandardOutput.ReadToEndAsync(timeout.Token); var stderr = process.StandardError.ReadToEndAsync(timeout.Token);
        try { await process.WaitForExitAsync(timeout.Token); await stderr; }
        catch (OperationCanceledException) {
            try { if (!process.HasExited) { process.Kill(true); await process.WaitForExitAsync(CancellationToken.None); } } catch (InvalidOperationException) { }
            if (ct.IsCancellationRequested) throw;
            throw new VideoException("Video processing took too long. Choose a shorter or lower-resolution video.");
        }
        if (process.ExitCode != 0) throw new VideoException("This video could not be read or converted. Choose an MP4, MOV or WebM video.");
        return await stdout;
    }
    public sealed class VideoException(string message) : Exception(message);
}
