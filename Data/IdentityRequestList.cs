using System.Globalization;

namespace tts.Data;

// List visibility is separate from verification status and document retention.
public static class IdentityRequestList
{
    public const string ArchiveAction = "id-archive";
    public const string RestoreAction = "id-restore";
    public static string Key(long id) => "Identity request #" + id.ToString(CultureInfo.InvariantCulture);
    public static bool CanArchive(string status) => status is "approved" or "rejected" or "resubmit";
    public static long? RequestId(string key) => key.StartsWith("Identity request #", StringComparison.Ordinal)
        && long.TryParse(key[18..], NumberStyles.None, CultureInfo.InvariantCulture, out var id) && id > 0 ? id : null;
}
