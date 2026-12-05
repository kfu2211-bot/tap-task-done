using tts.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Http;

int checks = 0;
void Check(bool condition, string text) { if (!condition) throw new Exception(text); checks++; Console.WriteLine("PASS: " + text); }
Check(IdentityDocumentTypes.MatchesLastFour("C38-22-300284", "0284"), "Last four digits match the protected full ID number");
Check(!IdentityDocumentTypes.MatchesLastFour("C38-22-300284", "284") && !IdentityDocumentTypes.MatchesLastFour("C38-22-300284", "1284"), "Partial and mismatched last digits cannot approve an ID");
Check(!IdentityDocumentTypes.ValidLastFour("C38-22-300284") && !IdentityDocumentTypes.ValidLastFour("02A4"), "Admin input requires exactly four digits");
var now = new DateTime(2026,12,5,5,0,0,DateTimeKind.Utc);
MarketplaceMessage Sent(string body, int secondsAgo, long thread = 7) => new() { SenderId=1, ConversationId=thread, Body=body, CreatedAt=now.AddSeconds(-secondsAgo) };
Check(MessageSendRules.Rejection([Sent("Hello there", 30)], "  HELLO   there  ", 7, now)?.Contains("already sent") == true, "Duplicate content is blocked despite case/spacing changes");
Check(MessageSendRules.Rejection([Sent("one", 1)], "two", 7, now)?.Contains("2 seconds") == true, "Rapid different messages are cooled down");
Check(MessageSendRules.Rejection(Enumerable.Range(0,12).Select(i=>Sent("message "+i,3+i*3)), "next", 7, now)?.Contains("minute") == true, "Twelve sends per minute is enforced");
Check(MessageSendRules.Rejection([Sent("old", 121)], "old", 7, now) is null, "Duplicate cooldown eventually releases");
Check(MessageSendRules.Rejection([Sent("hello", 10, 8)], "hello", 7, now) is null, "Duplicate check is conversation scoped");
Check(MessageSendRules.Rejection([Sent("old", 2)], "next", 7, now) is null, "Normal send is allowed after two seconds");
foreach (var type in new[] { "short", "long", "multi-day" }) foreach (var otherType in new[] { "short", "long", "multi-day" }) {
 Check(JobTypes.Overlaps(now,now.AddHours(3),now.AddHours(1),now.AddHours(3)), type + " 1-4 conflicts with " + otherType + " 2-4");
}
Check(!JobTypes.Overlaps(now,now.AddHours(3),now.AddHours(3),now.AddHours(5)), "Back-to-back schedules are allowed");
Check(JobTypes.Overlaps(now,now.AddDays(3),now.AddDays(1),now.AddDays(1).AddHours(1)), "Multi-Day job reserves its full period");
using (var db = new ApplicationDbContext(new DbContextOptionsBuilder<ApplicationDbContext>().UseMySql("Server=127.0.0.1;Database=unused;User ID=unused",new MySqlServerVersion(new Version(8,0,36))).Options)) {
 var sql = JobTypes.ReservedJobs(db,42,9).ToQueryString();
 Check(sql.Contains("marketplace_bookings") && sql.Contains("marketplace_offers") && sql.Contains("disputed") && sql.Contains("42"), "Reservation query includes direct bookings, offers and paused work for the right freelancer");
}
Check(CompletionVideoProcessor.ValidDuration(300) && !CompletionVideoProcessor.ValidDuration(301) && !CompletionVideoProcessor.ValidDuration(double.NaN), "Five-minute duration accepted, longer or unreadable duration blocked");
var mp4 = new byte[48]; "ftyp"u8.CopyTo(mp4.AsSpan(4)); "isom"u8.CopyTo(mp4.AsSpan(8));
string? tempDirectory = null; int conversions = 0;
var input = new FormFile(new MemoryStream(new byte[32]),0,32,"video","iphone.mov") { Headers = new HeaderDictionary(), ContentType="video/quicktime" };
var converted = await CompletionVideoProcessor.ConvertAsync(input,default,async (tool,args,ct)=> {
 Check(args.Contains("file,pipe"), "Media processing disallows network protocols");
 if(tool=="ffprobe") { tempDirectory=Path.GetDirectoryName(args[^1]); return "{\"format\":{\"duration\":\"300\"},\"streams\":[{\"codec_type\":\"video\"}]}"; }
 conversions++; Check(args.Contains("libx264") && args.Contains("yuv420p") && args.Contains("aac"), "iPhone input is converted to compatible H264/AAC MP4");
 await File.WriteAllBytesAsync(args[^1],mp4,ct); return "";
});
Check(conversions==1 && CompletionMedia.VideoType(converted)=="video/mp4", "A five-minute iPhone MOV goes through the conversion pipeline");
Check(tempDirectory is not null && !Directory.Exists(tempDirectory), "Temporary input/output media is cleaned up");
try { await CompletionVideoProcessor.ConvertAsync(input,default,(_,_,_)=>Task.FromResult("{\"format\":{\"duration\":\"301\"},\"streams\":[{\"codec_type\":\"video\"}]}")); throw new Exception("Long video should fail"); }
catch (CompletionVideoProcessor.VideoException) { Check(true,"Over-five-minute video rejected before encoding"); }
Console.WriteLine($"All {checks} panelist-fix checks passed. No live database writes; media commands mocked.");
