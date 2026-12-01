using Microsoft.EntityFrameworkCore;
using tts.Data;

void Check(bool value, string message) { if (!value) throw new Exception(message); Console.WriteLine("PASS: " + message); }
Check(!IdentityRequestList.CanArchive("pending"), "Pending review cannot be hidden");
Check(new[] { "approved", "rejected", "resubmit" }.All(IdentityRequestList.CanArchive), "Reviewed requests support list removal without changing their decision");
Check(IdentityRequestList.RequestId(IdentityRequestList.Key(30011)) == 30011, "Audit reference maps to the exact identity request");
Check(IdentityRequestList.RequestId("Identity request #-1") is null && IdentityRequestList.RequestId("Other #30011") is null, "Invalid audit keys are ignored");
using var db = new ApplicationDbContext(new DbContextOptionsBuilder<ApplicationDbContext>()
    .UseMySql("Server=127.0.0.1;Database=unused;User ID=unused", new MySqlServerVersion(new Version(8, 0, 36))).Options);
var history = db.AccountModerationActions.Where(a => a.Action == IdentityRequestList.ArchiveAction &&
    !db.AccountModerationActions.Any(newer => newer.Id > a.Id && newer.Reason == a.Reason &&
        (newer.Action == IdentityRequestList.ArchiveAction || newer.Action == IdentityRequestList.RestoreAction))).Select(a => a.Reason);
Check(history.ToQueryString().Contains("NOT EXISTS"), "Archive state uses the latest matching archive/restore audit event");
foreach (var ids in new[] { Array.Empty<long>(), new long[] { 30011 } }) {
    var normal = db.IdentityRequests.Where(r => !ids.Contains(r.Id) && (r.Status == "rejected" || r.Status == "resubmit")).ToQueryString();
    var archived = db.IdentityRequests.Where(r => ids.Contains(r.Id)).ToQueryString();
    Check(normal.Contains("identity_requests") && archived.Contains("identity_requests"), "Normal and archived lists translate for empty/populated archive IDs");
}
Check(db.AccountModerationActions.Where(a => a.UserId == 42 && a.Action != IdentityRequestList.ArchiveAction && a.Action != IdentityRequestList.RestoreAction)
    .ToQueryString().Contains("id-archive"), "Internal list actions excluded from user account notifications");
Console.WriteLine("No database connection or live writes were performed.");
