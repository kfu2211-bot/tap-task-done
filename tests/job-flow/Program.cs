using Microsoft.Extensions.Configuration;
using System.Text;
using tts.Data;
using Microsoft.EntityFrameworkCore;

var checks = 0;
void Check(bool condition, string label)
{
    if (!condition) throw new Exception(label);
    checks++;
    Console.WriteLine("PASS " + label);
}

var progressStatusProperty = new ApplicationDbContext(new DbContextOptionsBuilder<ApplicationDbContext>()
    .UseMySql("Server=localhost;Database=status_model_only;User=test;Password=test", new MySqlServerVersion(new Version(8,0,36))).Options)
    .Model.FindEntityType(typeof(TaskProgressEvent))!.FindProperty(nameof(TaskProgressEvent.Status))!;
Check(progressStatusProperty.GetMaxLength() == TaskProgress.EventStatusMaxLength, "Progress status model reserves 64 characters");
var progressStatuses = typeof(TaskProgress).Assembly.GetTypes().Where(t => t.Namespace == "tts.Data")
    .SelectMany(t => t.GetFields(System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.Static))
    .Where(f => f.IsLiteral && f.FieldType == typeof(string)).Select(f => f.GetRawConstantValue() as string)
    .Where(s => s is not null && System.Text.RegularExpressions.Regex.IsMatch(s, "^[a-z]+(?:-[a-z]+)+$"));
Check(progressStatuses.All(s => s!.Length <= TaskProgress.EventStatusMaxLength), "Workflow event constants fit the progress status column");
Check(new[] { CompletionFollowUp.Requested, CompletionFollowUp.KeptPending, CompletionFollowUp.Response, "completion-client-reminded" }.All(s => s.Length <= progressStatusProperty.GetMaxLength()), "Completion request, response, admin decision and reminder fit the mapped column");

var revisionOffer = new MarketplaceOffer { Id = 42, Status = "pending", Price = 700, Message = "Original offer" };
var originalRevision = OfferRevision.For(revisionOffer);
revisionOffer.Price = 701;
Check(OfferRevision.For(revisionOffer) != originalRevision, "A revised price invalidates stale acceptance");
revisionOffer.Price = 700;
revisionOffer.Message = "Changed scope";
Check(OfferRevision.For(revisionOffer) != originalRevision, "Changed offer terms invalidate stale acceptance");
revisionOffer.Message = "Original offer";
revisionOffer.Status = "withdrawn";
Check(OfferRevision.For(revisionOffer) != originalRevision, "Withdrawal invalidates pending offer controls");

var quickTask = new MarketplaceTask { Id = 51, JobType = "short", ScheduleText = "2026-11-23T10:00", WorkEndUtc = new DateTime(2026,11,23,4,0,0,DateTimeKind.Utc), Description = "Clean room", Location = "Bacolor" };
var acceptedSnapshot = TaskAcceptanceTerms.Revision(quickTask, 700);
Check(TaskAcceptanceTerms.Revision(quickTask, 700.00m) == acceptedSnapshot, "Equivalent decimal amounts preserve the same acceptance evidence");
quickTask.WorkEndUtc = DateTime.SpecifyKind(quickTask.WorkEndUtc!.Value, DateTimeKind.Unspecified);
Check(TaskAcceptanceTerms.Revision(quickTask, 700) == acceptedSnapshot, "Database DateTime kind does not invalidate unchanged terms");
Check(TaskAcceptanceTerms.CanUseAcceptance(quickTask, 700, acceptedSnapshot), "Unchanged valid Short Job acceptance supplies initial agreement confirmation");
Check(!TaskAcceptanceTerms.CanUseAcceptance(quickTask, 701, acceptedSnapshot), "Different agreed price cannot reuse an earlier acceptance");
quickTask.ScheduleText = "2026-11-23T11:00";
Check(!TaskAcceptanceTerms.CanUseAcceptance(quickTask, 700, acceptedSnapshot), "Rescheduled Short Job requires a new confirmation");
quickTask.ScheduleText = "2026-11-23T10:00"; quickTask.Description = "Clean entire house";
Check(!TaskAcceptanceTerms.CanUseAcceptance(quickTask, 700, acceptedSnapshot), "Changed scope cannot reuse initial acceptance");
Check(!TaskAcceptanceTerms.CanUseAcceptance(quickTask, 700, null), "Legacy jobs without terms evidence retain explicit review");
quickTask.JobType = "long";
Check(!TaskAcceptanceTerms.CanUseAcceptance(quickTask, 700, TaskAcceptanceTerms.Revision(quickTask,700)), "Long Jobs retain the existing explicit agreement flow");

var reminderConfig = new Microsoft.Extensions.Configuration.ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?> { ["RENDER_EXTERNAL_URL"] = "https://example.test" }).Build();
Directory.CreateDirectory("obj/schedule-email-previews");
foreach (var mailLanguage in new[] { "en", "fil" }) foreach (var mailTheme in new[] { "light", "dark" }) foreach (var mailKind in new[] { "schedule_overdue", "schedule_1h", "schedule_24h" }) {
    var mail = ScheduleReminderTemplate.Create(90041, "Cleaning <script>alert(1)</script>", new DateTime(2026,11,22,15,11,0,DateTimeKind.Utc), mailKind, mailLanguage, mailTheme, reminderConfig);
    Check(mail.Html.Contains("&lt;script&gt;") && !mail.Html.Contains("<script>"), "Email safely encodes task content");
    Check(mail.Html.Contains("https://example.test/Tracking?taskId=90041") && mail.Text.Contains("https://example.test/Tracking?taskId=90041"), "HTML and plain-text reminders link to the task on the configured site");
    Check(mail.Html.Contains("11:11 PM PHT"), "Reminder displays arrival in Philippine time");
    Check(mail.Subject.Length < 70 && !mail.Subject.Contains(" / "), "Reminder subject is concise and uses one language");
    Check(mailLanguage == "fil" ? mail.Text.Contains("Buksan ang Tracking") && !mail.Text.Contains("Open Tracking") : mail.Text.Contains("Open Tracking") && !mail.Text.Contains("Buksan ang Tracking"), "Reminder uses the recipient language without duplicate bilingual paragraphs");
    File.WriteAllText($"obj/schedule-email-previews/{mailLanguage}-{mailTheme}-{mailKind}.html", mail.Html);
}
File.WriteAllText("obj/schedule-email-previews/preview-light.html", ScheduleReminderTemplate.Create(90041,"Cleaning",new DateTime(2026,11,22,15,11,0,DateTimeKind.Utc),"schedule_overdue","fil","light",reminderConfig).Html);
File.WriteAllText("obj/schedule-email-previews/preview-dark.html", ScheduleReminderTemplate.Create(90041,"Cleaning",new DateTime(2026,11,22,15,11,0,DateTimeKind.Utc),"schedule_overdue","en","dark",reminderConfig).Html);
var unsafeReminderConfig = new Microsoft.Extensions.Configuration.ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?> { ["EmailDelivery:PublicBaseUrl"] = "javascript:alert(1)" }).Build();
var rejectedReminderUrl = false;
try { ScheduleReminderTemplate.Create(1,"Task",DateTime.UtcNow,"schedule_1h","en","light",unsafeReminderConfig); } catch (InvalidOperationException) { rejectedReminderUrl = true; }
Check(rejectedReminderUrl, "Email buttons reject unsafe base URLs");

Check(AdminAccountVerification.CanManage("admin",1,"client",2), "Admin may manually verify another client account");
Check(AdminAccountVerification.CanManage("admin",1,"freelancer",2), "Admin may manually verify another freelancer account");
Check(!AdminAccountVerification.CanManage("moderator",1,"client",2), "Moderator cannot force verification");
Check(!AdminAccountVerification.CanManage("client",1,"client",2), "Ordinary users cannot force verification");
Check(!AdminAccountVerification.CanManage("admin",1,"client",1), "Admin cannot change own verification");
Check(!AdminAccountVerification.CanManage("admin",1,"admin",2) && !AdminAccountVerification.CanManage("admin",1,"moderator",2), "Staff verification is protected");
Check(!AdminAccountVerification.CanManage("admin",1,"deleted",2), "Deleted accounts cannot be verified");
Check(AdminAccountVerification.ValidInput("identity","verify","Testing override",true), "Explicitly confirmed identity testing override is valid");
Check(!AdminAccountVerification.ValidInput("email","verify","Testing",false), "Verification cannot be changed without explicit confirmation");
Check(!AdminAccountVerification.ValidInput("email","verify","  ",true) && !AdminAccountVerification.ValidInput("email","verify",new string('x',401),true), "Admin verification requires a bounded reason");
Check(!AdminAccountVerification.ValidInput("role","admin","Testing",true), "Verification action cannot promote privileges");
Check(!AdminAccountVerification.ValidInput("email","delete","Testing",true), "Verification action cannot delete an account");
var verificationState = new AccountVerificationState(2,"user@example.test",true,DateTime.UtcNow,10,"approved",DateTime.UtcNow);
Check(verificationState.Revision != (verificationState with { IdentityStatus = "resubmit" }).Revision, "Revoked identity invalidates stale admin verification forms");
Check(verificationState.Revision != (verificationState with { Email = "other@example.test" }).Revision, "Email changes invalidate old verification confirmation");
Check(verificationState.Revision != (verificationState with { IdentityId = 11 }).Revision, "New identity submissions invalidate old admin review");
Check((verificationState with { IdentityStatus = "resubmit" }).IdentityLabel == "Needs re-verification", "Identity revocation displays a clear re-verification status");
Check(!IdentityWorkGate.ApprovedStatus("resubmit") && !IdentityWorkGate.ApprovedStatus("pending") && IdentityWorkGate.ApprovedStatus("approved"), "Identity approval gate denies revoked or pending identity");
Check(AdminAccountVerification.ActionLabel("email-unverify") != "Penalty lifted" && AdminAccountVerification.ActionLabel("id-verify") == "Identity verified by admin", "Verification decisions have accurate history labels");

Check(ServiceRatingRules.ViewerRole(false,false) == "freelancer", "A client review is received in the freelancer role");
Check(ServiceRatingRules.ViewerRole(true,false) == "client", "A freelancer review is received in the client role");
Check(ServiceRatingRules.ViewerRole(false,true) == "client", "Client-written feedback appears in given/client ratings");
Check(ServiceRatingRules.ViewerRole(true,true) == "freelancer", "Freelancer-written feedback appears in given/freelancer ratings");
Check(ServiceRatingRules.ResolveRole("both","admin",null) == "client", "Unknown rating-role filters cannot select privileged views");
var scopedRatings = new[] { new MarketplaceReview { Id=1,ClientId=10,FreelancerId=20 },new MarketplaceReview { Id=2,ClientId=30,FreelancerId=10 },new MarketplaceReview { Id=3,ClientId=30,FreelancerId=40 } }.AsQueryable();
Check(ServiceRatingRules.VisibleTo(scopedRatings,10).Select(r=>r.Id).SequenceEqual(new long[]{1,2}), "Personal ratings include both participant roles and exclude other accounts");
Check(!ServiceRatingRules.VisibleTo(scopedRatings,0).Any(), "Unauthenticated identity cannot select private ratings");

Check(ServiceRatingRules.ResolveRole("client",null,"freelancer") == "client", "Client-only account cannot inherit an old freelancer workspace");
Check(ServiceRatingRules.ResolveRole("client","freelancer","freelancer") == "client", "Client-only account cannot force freelancer ratings with a URL");
Check(ServiceRatingRules.ResolveRole("freelancer","client","client") == "freelancer", "Freelancer-only account cannot switch into client ratings");
Check(ServiceRatingRules.ResolveRole("both",null,"client") == "client", "Dual-role ratings default to the active client workspace");
Check(ServiceRatingRules.ResolveRole("both",null,"freelancer") == "freelancer", "Dual-role ratings default to the active freelancer workspace");
Check(ServiceRatingRules.ResolveRole("both","freelancer","client") == "freelancer", "Dual-role account can explicitly choose freelancer ratings");
Check(ServiceRatingRules.ResolveRole("both","all","client") == "client", "All-roles URL cannot mix client and freelancer ratings");
Check(ServiceRatingRules.CanSwitchRoles("both") && !ServiceRatingRules.CanSwitchRoles("client") && !ServiceRatingRules.CanSwitchRoles("freelancer"), "Only accounts with both saved roles receive the role switcher");
var directionalRatings = new[] { (ByFreelancer:true, Given:false,Rating:5), (ByFreelancer:false,Given:true,Rating:4), (ByFreelancer:false,Given:false,Rating:1), (ByFreelancer:true,Given:true,Rating:3) };
Check(directionalRatings.Where(r=>!r.Given && ServiceRatingRules.ViewerRole(r.ByFreelancer,r.Given)=="client").Average(r=>r.Rating)==5, "Client average includes ratings from freelancers only");
Check(directionalRatings.Where(r=>!r.Given && ServiceRatingRules.ViewerRole(r.ByFreelancer,r.Given)=="freelancer").Average(r=>r.Rating)==1, "Freelancer average includes ratings from clients only");
Check(directionalRatings.Single(r=>r.Given && ServiceRatingRules.ViewerRole(r.ByFreelancer,r.Given)=="client").Rating==4, "Client given tab shows only ratings written for freelancers");
Check(directionalRatings.Single(r=>r.Given && ServiceRatingRules.ViewerRole(r.ByFreelancer,r.Given)=="freelancer").Rating==3, "Freelancer given tab shows only ratings written for clients");

Check(!TaskTracking.ShowPicker(false,0) && !TaskTracking.ShowPicker(false,1), "Tracking omits the selector when there is zero or one active task");
Check(TaskTracking.ShowPicker(false,2), "Tracking keeps a switcher for multiple active tasks");
Check(!TaskTracking.ShowPicker(true,2), "Historical task view never shows the active task switcher");
var historyTask = new MarketplaceTask { Id=77,ClientId=10,Status="completed" };
var historyOffer = new MarketplaceOffer { TaskId=77,FreelancerId=20,Status="accepted" };
Check(TaskTracking.FullHistory(historyTask,historyOffer,10) && TaskTracking.FullHistory(historyTask,historyOffer,20), "Owner and assigned freelancer share the canonical completed-task history");
Check(!TaskTracking.FullHistory(historyTask,historyOffer,30) && !TaskTracking.FullHistory(historyTask,historyOffer,0), "Unrelated or anonymous accounts cannot open canonical private history");
Check(!TaskTracking.FullHistory(historyTask,new MarketplaceOffer {FreelancerId=30,Status="declined"},30), "Unselected bidders cannot enter private progression through a record link");
historyTask.Status="cancelled"; Check(TaskTracking.FullHistory(historyTask,historyOffer,20), "Accepted cancelled work keeps its consolidated history");
historyTask.Status="expired"; Check(!TaskTracking.FullHistory(historyTask,historyOffer,10), "Unassigned expired records retain their separate closed-post history");


// A–F recovery boundaries. No live database writes.
var reviewRequest = new TaskProgressEvent { Status=TaskProgress.CancellationRequested, ActorId=10 };
Check(JobCancellation.CanRespond(20,10,20,reviewRequest) && !JobCancellation.CanRespond(10,10,20,reviewRequest), "Only the counterpart can approve a client cancellation request");
reviewRequest.ActorId=20;
Check(JobCancellation.CanRespond(10,10,20,reviewRequest) && !JobCancellation.CanRespond(20,10,20,reviewRequest), "Freelancer requests use the same bilateral decision rule");
Check(!JobCancellation.CanRespond(30,10,20,reviewRequest) && !JobCancellation.CanRespond(0,10,20,reviewRequest), "Unrelated and anonymous actors cannot decide cancellation");
Check(!JobCancellation.NeedsReview("assigned") && JobCancellation.NeedsReview("on-the-way") && JobCancellation.NeedsReview("in-progress"), "Cancellation becomes bilateral once travel starts");
var flowNow = new DateTime(2026,11,24,4,0,0,DateTimeKind.Utc);
var lateJob = new MarketplaceTask { Id=501, ClientId=10, Status="assigned", JobType="long", ScheduleText="2026-11-24T11:00", WorkEndUtc=flowNow.AddHours(4) };
var lateAgreement = new WorkAgreement { TaskId=501, Version=3, ClientConfirmedAtUtc=flowNow.AddHours(-2), FreelancerConfirmedAtUtc=flowNow.AddHours(-2) };
var confirmations = new List<TaskProgressEvent>();
Check(OverduePlan.Required(lateJob,flowNow) && !OverduePlan.Ready(lateJob,lateAgreement,confirmations,20,flowNow), "An hour-late job cannot travel without a jointly renewed plan");
confirmations.Add(new() { TaskId=501, Status=OverduePlan.Event, ActorId=10, Note="3", CreatedAtUtc=flowNow });
Check(!OverduePlan.Ready(lateJob,lateAgreement,confirmations,20,flowNow), "One overdue confirmation never impersonates both participants");
confirmations.Add(new() { TaskId=501, Status=OverduePlan.Event, ActorId=20, Note="3", CreatedAtUtc=flowNow });
Check(OverduePlan.Ready(lateJob,lateAgreement,confirmations,20,flowNow), "Both participants can continue an overdue job within its remaining work period");
Check(!OverduePlan.Ready(lateJob,lateAgreement,confirmations,20,flowNow.AddHours(2).AddSeconds(1)), "Overdue confirmations expire after two hours");
lateAgreement.Version=4;
Check(!OverduePlan.Ready(lateJob,lateAgreement,confirmations,20,flowNow), "A revised agreement invalidates old travel-plan confirmations");
lateAgreement.Version=3; lateJob.WorkEndUtc=flowNow;
Check(OverduePlan.Expired(lateJob,flowNow) && !OverduePlan.Ready(lateJob,lateAgreement,confirmations,20,flowNow), "An expired expected finish requires rescheduling even when both had confirmed");
lateJob.WorkEndUtc=flowNow.AddHours(4);
Check(!OverduePlan.Required(lateJob,flowNow.AddMinutes(-31)), "The overdue recovery gate does not add confirmation to an on-time job");
Check(!OverduePlan.Confirmed(confirmations,lateAgreement,30,flowNow) && !OverduePlan.Confirmed(confirmations,lateAgreement,0,flowNow), "Travel confirmation is actor scoped");
foreach (var type in new[] { "short", "long", "multi-day" }) {
    foreach (var state in new[] { "on-the-way", "arrived", "in-progress" }) {
        var running = new MarketplaceTask { Status = state, JobType = type, WorkEndUtc = flowNow };
        Check(OverduePlan.RunningLate(running, flowNow) && !OverduePlan.RunningLate(running, flowNow.AddSeconds(-1)), "Overrun notice starts at expected finish for " + type + " / " + state);
        Check(running.Status == state && !OverduePlan.Expired(running, flowNow) && !OverduePlan.Required(running, flowNow), "Overrun preserves active status and does not reapply the pre-travel gate");
    }
}
foreach (var state in new[] { "assigned", "awaiting-confirmation", "completed", "cancelled", "disputed" })
    Check(!OverduePlan.RunningLate(new MarketplaceTask { Status = state, WorkEndUtc = flowNow }, flowNow), "Overrun notice excludes " + state);
var waitingJob = new MarketplaceTask { Id=501, Status="awaiting-confirmation", JobType="long" };
var reviewEvents = new List<TaskProgressEvent> { new() { Id=1,Status="awaiting-confirmation",CreatedAtUtc=flowNow.AddHours(-24) } };
Check(CompletionFollowUp.Due(waitingJob,reviewEvents,flowNow) && !CompletionFollowUp.Due(waitingJob,reviewEvents,flowNow.AddSeconds(-1)), "Completion review opens at the 24-hour boundary");
reviewEvents.Add(new() { Id=2,Status=CompletionFollowUp.Requested,CreatedAtUtc=flowNow });
Check(CompletionFollowUp.Pending(reviewEvents), "A requested completion review stays pending without changing job status");
reviewEvents.Add(new() { Id=3,Status=CompletionFollowUp.KeptPending,CreatedAtUtc=flowNow });
Check(!CompletionFollowUp.Pending(reviewEvents) && !CompletionFollowUp.Due(waitingJob,reviewEvents,flowNow), "An admin keep-pending decision closes the request and starts a fresh follow-up wait");
Check(CompletionFollowUp.Due(waitingJob,reviewEvents,flowNow.AddHours(24)), "Another review can be requested after the reviewed follow-up period");
waitingJob.Status="completed";
Check(!CompletionFollowUp.Due(waitingJob,reviewEvents,flowNow.AddDays(3)), "Completed jobs never accept follow-up escalation");
var multiProject = new MarketplaceTask { JobType="multi-day", Status="in-progress" };
Check(JobDailyUpdate.Allowed(multiProject,20,20,"Day one complete"), "The assigned freelancer can add an optional daily note during multi-day work");
Check(!JobDailyUpdate.Allowed(multiProject,10,20,"Client note") && !JobDailyUpdate.Allowed(multiProject,0,20,"Note"), "Other actors cannot add freelancer progress notes");
Check(!JobDailyUpdate.Allowed(multiProject,20,20," ") && !JobDailyUpdate.Allowed(multiProject,20,20,new string('x',1001)), "Progress update length is bounded");
multiProject.Status="awaiting-confirmation";
Check(!JobDailyUpdate.Allowed(multiProject,20,20,"More work"), "Daily notes cannot mutate submitted or completed work");
multiProject.Status="in-progress";multiProject.JobType="short";
Check(!JobDailyUpdate.Allowed(multiProject,20,20,"Note"), "Short jobs do not get multi-day attendance controls");
var changedOffer = new MarketplaceOffer { Id=99,TaskId=501,FreelancerId=20,Price=650 };
var priceEvent = OfferPriceHistory.Record(changedOffer,700);
Check(OfferPriceHistory.Parse(priceEvent.Note) is { OfferId:99,Previous:700,Current:650 }, "Offer revisions preserve exact previous and current prices");
Check(OfferPriceHistory.Parse("not-json") is null && OfferPriceHistory.Parse("{}") is null, "Malformed historical offer records fail closed");
Check(TaskProgress.ValidCompletion(null,false), "Optional daily notes never become a requirement to finish the whole project");

var evidenceRevision = CompletionFollowUp.Revision(waitingJob,reviewEvents);
reviewEvents[0].Note="Changed completion note";
Check(CompletionFollowUp.Revision(waitingJob,reviewEvents)!=evidenceRevision, "Editing completion evidence invalidates the admin review token");
evidenceRevision = CompletionFollowUp.Revision(waitingJob,reviewEvents);
reviewEvents.Add(new() { Id=100,Status=CompletionFollowUp.Response,Note="Client explanation",CreatedAtUtc=flowNow });
Check(CompletionFollowUp.Revision(waitingJob,reviewEvents)!=evidenceRevision, "A new participant response invalidates a stale admin decision");

Check(WorkspaceNavigation.SafeReturn("/MyJobs?view=completed#job-42")=="/MyJobs?view=completed#job-42", "Profile return paths preserve workspace filters and anchors");
foreach(var unsafeReturn in new[] { "https://evil.test", "//evil.test", "/Logout", "/ReviewProfile?id=1", "/FindPost\\evil", "/FindPost%2f..%2fLogout", "/FindPost\r\nLocation: evil" })
    Check(WorkspaceNavigation.SafeReturn(unsafeReturn) is null, "Unsafe or unrelated profile return destination is rejected");
var navContext=new Microsoft.AspNetCore.Http.DefaultHttpContext(); navContext.Request.Scheme="https";navContext.Request.Host=new Microsoft.AspNetCore.Http.HostString("example.test");
navContext.Request.Headers.Referer="https://example.test/Reviews?view=given";
Check(WorkspaceNavigation.ProfileBack(navContext.Request,null)=="/Reviews?view=given", "Profile can recover a same-origin referrer when no explicit return link was supplied");
navContext.Request.Headers.Referer="https://evil.test/Reviews";
Check(WorkspaceNavigation.ProfileBack(navContext.Request,null)=="/Dashboard", "External referrers use a safe workspace fallback");
navContext.Request.Path="/Tracking";navContext.Request.QueryString=new Microsoft.AspNetCore.Http.QueryString("?legacy=1&taskId=42");
Check(WorkspaceNavigation.WithoutLegacy(navContext.Request)=="/Tracking?taskId=42", "Retired prototype links retain the selected task on the current screen");
var canonicalTask=new MarketplaceTask {ClientId=10,Status="in-progress"};var canonicalOffer=new MarketplaceOffer {FreelancerId=20,Status="accepted"};
Check(TaskTracking.CanOpenWorkspace(canonicalTask,canonicalOffer,10)&&TaskTracking.CanOpenWorkspace(canonicalTask,canonicalOffer,20), "Owner and assigned worker use one canonical active workspace");
Check(!TaskTracking.CanOpenWorkspace(canonicalTask,canonicalOffer,30), "A different bidder cannot enter the assigned workspace");
canonicalOffer.Status="declined";
Check(!TaskTracking.CanOpenWorkspace(canonicalTask,canonicalOffer,20), "A declined conversation stays a limited preview");
Check(!TaskTracking.HasWorkspace("moderated")&&!TaskTracking.HasWorkspace("expired"), "Closed unassigned posts do not link into an unavailable tracking screen");
Check(JobTypes.Help("short").Contains("only one job")&&JobTypes.Help("long").Contains("Once travel starts")&&JobTypes.Help("multi-day").Contains("full period"), "Job descriptions explain the actual availability rules without changing duration validation");

var trackingTasks = new[] {
    new MarketplaceTask { Id = 1, Status = "assigned" },
    new MarketplaceTask { Id = 2, Status = "awaiting-confirmation" },
    new MarketplaceTask { Id = 3, Status = "completed" },
    new MarketplaceTask { Id = 4, Status = "cancelled" },
    new MarketplaceTask { Id = 5, Status = "open" }
}.AsQueryable();
var expiredTask = new MarketplaceTask { Id = 17, ClientId = 42, Status = "expired" };
var withdrawnOffer = new MarketplaceOffer { TaskId = 17, Status = "withdrawn" };
Check(JobActivity.InView(expiredTask, withdrawnOffer, "closed", false, DateTime.UtcNow), "Expired task with withdrawn offer appears in Closed");
Check(!JobActivity.InView(expiredTask, withdrawnOffer, "offers", false, DateTime.UtcNow), "Closed work does not leak into My offers");
Check(JobActivity.MatchesClosed(expiredTask, withdrawnOffer, "expired") && JobActivity.MatchesClosed(expiredTask, withdrawnOffer, "withdrawn"), "Task expiration and offer withdrawal remain independently filterable");
Check(!JobActivity.MatchesClosed(expiredTask, withdrawnOffer, "cancelled"), "Expired does not pretend to mean cancelled");
Check(JobActivity.IsClosed(new MarketplaceTask { Status = "open" }, withdrawnOffer), "Withdrawn offer is closed even while the public task stays open");
Check(JobActivity.InView(new MarketplaceTask { Status = "open" }, new MarketplaceOffer { Status = "pending" }, "offers", false, DateTime.UtcNow), "Open pending offer remains in My offers");
Check(!JobActivity.InView(new MarketplaceTask { Status = "assigned" }, new MarketplaceOffer { Status = "accepted" }, "offers", false, DateTime.UtcNow), "Accepted offer is removed from My offers");
Check(JobActivity.InView(new MarketplaceTask { Status = "assigned" }, new MarketplaceOffer { Status = "declined" }, "offers", false, DateTime.UtcNow), "Declined offers remain available in the declined view");
Check(!JobActivity.InView(new MarketplaceTask { Status = "assigned" }, new MarketplaceOffer { Status = "declined" }, "offers", true, DateTime.UtcNow), "Pending view does not include declined offers");
Check(!JobActivity.InView(new MarketplaceTask { Status = "moderated" }, new MarketplaceOffer { Status = "accepted" }, "active", false, DateTime.UtcNow), "Removed work cannot appear as active");
Check(JobActivity.InView(new MarketplaceTask { Status = "completed" }, new MarketplaceOffer { Status = "accepted" }, "completed", false, DateTime.UtcNow), "Completed accepted work retains its own tab");
Check(TaskReuse.CanReuse(expiredTask, 42) && !TaskReuse.CanReuse(expiredTask, 43), "Only the original client can reuse an expired task");
Check(!TaskReuse.CanReuse(new MarketplaceTask { ClientId = 42, Status = "in-progress" }, 42), "Active work cannot be recreated through closed-record actions");
var provenance = TaskReuse.SourceEvent(99, expiredTask.Id, 42);
Check(provenance.TaskId == 99 && provenance.Note == "17" && provenance.ActorId == 42 && expiredTask.Status == "expired", "New task keeps a source reference without changing original history");
foreach (var closedStatus in new[] { "completed", "cancelled", "canceled", "expired", "moderated" })
{
    Check(tts.Pages.MessagesModel.IsArchived(closedStatus), $"{closedStatus} conversations belong in Archived");
    Check(!tts.Pages.MessagesModel.MaySend(closedStatus, true, true, true), $"{closedStatus} blocks messaging even with an accepted offer or pending booking");
}
Check(!tts.Pages.MessagesModel.IsArchived("awaiting-confirmation") && tts.Pages.MessagesModel.MaySend("awaiting-confirmation", true, false), "Work awaiting client confirmation keeps its conversation active");
Check(!tts.Pages.MessagesModel.IsArchived("inquiry") && tts.Pages.MessagesModel.MaySend("inquiry", false, false, true), "Private service inquiries remain active");
Check(TaskTracking.VisibleTasks(trackingTasks).Select(t => t.Id).SequenceEqual(new long[] { 1, 2 }), "Tracking excludes completed/cancelled/open tasks and retains work awaiting client confirmation");
Check(TaskTracking.VisibleTasks(trackingTasks, 3).Select(t => t.Id).SequenceEqual(new long[] { 1, 2, 3 }), "Explicit history request includes only the requested completed task alongside active candidates");
Check(!TaskTracking.VisibleTasks(trackingTasks, 999).Any(t => t.Status == "completed"), "Unknown history ID does not expose unrelated completed tasks");

Check(TaskProgress.ValidCompletion("Work completed.", false), "Completion note alone is accepted");
Check(TaskProgress.ValidCompletion(null, true), "Video alone is accepted");
Check(TaskProgress.ValidCompletion("Finished", true), "Note and video together are accepted");
Check(TaskProgress.ValidCompletion("   ", false), "Completion note and video are optional");
Check(!TaskProgress.ValidCompletion(new string('a', 1001), true), "Oversized completion note is rejected even with video");

var mp4 = new byte[32];
Encoding.ASCII.GetBytes("ftyp").CopyTo(mp4, 4);
Encoding.ASCII.GetBytes("isom").CopyTo(mp4, 8);
Check(CompletionMedia.VideoType(mp4) == "video/mp4", "MP4 signature is recognized");
var webm = new byte[32];
new byte[] { 0x1a, 0x45, 0xdf, 0xa3 }.CopyTo(webm, 0);
Encoding.ASCII.GetBytes("webm").CopyTo(webm, 8);
Check(CompletionMedia.VideoType(webm) == "video/webm", "WebM signature is recognized");
Check(CompletionMedia.VideoType([0xff, 0xd8, 0xff, 0xe0]) is null, "Photo cannot be uploaded as completion video");
Check(CompletionMedia.VideoType(new byte[CompletionMedia.MaxBytes + 1]) is null, "Oversized completion video is rejected");
Check(CompletionMedia.VideoType(new byte[32]) is null, "Unrecognized upload is rejected");

var plumbing = new MarketplaceTask { Category = "Repairs", SpecificService = "Plumbing" };
const string specialties = """{"Repairs":["Plumbing","Other: Small repairs"]}""";
Check(ServiceCatalog.Matches("Repairs", specialties, plumbing), "Matching specialization is included");
Check(!ServiceCatalog.Matches("Repairs", """{"Repairs":["Electrical repair"]}""", plumbing), "Other specialization does not match Plumbing");
Check(!ServiceCatalog.Matches("Repairs", null, plumbing), "Legacy category-only profile is not claimed to offer Plumbing");
Check(ServiceCatalog.Matches("Repairs", null, new MarketplaceTask { Category = "Repairs" }), "Legacy general task matches category");
Check(!ServiceCatalog.Matches("Cleaning", specialties, plumbing), "Different category is excluded");
Check(!ServiceCatalog.Matches(null, null, plumbing), "Empty profile requires All jobs");
Check(ServiceCatalog.Matches("Repairs", specialties, new MarketplaceTask { Category = "Repairs", SpecificService = "Other" }), "Custom category specialization is included");

Check(JobDuration.Valid(null), "Historical jobs can omit duration");
Check(JobDuration.Valid(120) && JobDuration.Display(120) == "2 hour(s)", "Two-hour estimate is preserved");
Check(!JobDuration.Valid(0) && !JobDuration.Valid(-1) && !JobDuration.Valid(43201), "Invalid duration values are rejected");
Check(AgreementRules.Editable("assigned") && AgreementRules.Editable("in-progress"), "Schedule can be revised before and during work");
Check(!AgreementRules.Editable("completed") && !AgreementRules.Editable("cancelled"), "Closed jobs cannot change agreement");
Check(!AgreementRules.SameTerms(new WorkAgreement { EstimatedMinutes = 60 }, new WorkAgreement { EstimatedMinutes = 120 }), "Duration change creates new terms");
Check(!AgreementRules.CanProceed(new WorkAgreement { ClientConfirmedAtUtc = DateTime.UtcNow }), "One-party confirmation cannot proceed");
Check(AgreementRules.CanProceed(new WorkAgreement { ClientConfirmedAtUtc = DateTime.UtcNow, FreelancerConfirmedAtUtc = DateTime.UtcNow }), "Both confirmations permit progress");
Check(JobCancellation.CanRequest("in-progress") && JobCancellation.CanRequest("on-the-way"), "Travelling and working jobs allow cancellation request");
Check(!JobCancellation.CanRequest("completed") && JobCancellation.CanRequest("assigned"), "Accepted jobs can request cancellation before travel; completed jobs remain closed");
Check(!TaskProgress.CanAdvance("completed", "finish", false, true, true), "Completed job cannot be finished again");
Check(!TaskProgress.CanAdvance("in-progress", "confirm", true, false, true), "Client confirmation requires submitted completion");
Check(JobTypes.Valid("short") && JobTypes.Valid("long") && JobTypes.Valid("multi-day"), "Only the three supported job types are accepted");
Check(!JobTypes.Valid(null) && !JobTypes.Valid("custom"), "Missing or invented job types are rejected on new work");
Check(JobTypes.Label(null) == "Not classified", "Historical work is not inferred from minutes");
var startText = "2026-11-25T09:00";
var startUtc = TaskSchedule.StartUtc(startText)!.Value;
Check(TaskSchedule.ScheduleLabel(startUtc, startUtc.AddMinutes(-1)) == "Scheduled", "Future schedule remains scheduled");
Check(TaskSchedule.SameStart(startText, startUtc.AddHours(8).ToString("yyyy-MM-ddTHH:mm")), "Equivalent schedule formats do not incorrectly block ongoing scope updates as past reschedules");
Check(TaskSchedule.ScheduleLabel(startUtc, startUtc) == "Due now", "Schedule is due at the exact start time");
Check(TaskSchedule.ScheduleLabel(startUtc, startUtc.AddMinutes(29)) == "Due now", "Due label covers the grace period");
Check(TaskSchedule.ScheduleLabel(startUtc, startUtc.AddMinutes(30)) == "Schedule overdue", "Schedule becomes overdue at 30 minutes without progress");
Check(TaskSchedule.ReminderKind(startUtc, startUtc.AddHours(-25)) is null, "No premature reminder before 24 hours");
Check(TaskSchedule.ReminderKind(startUtc, startUtc.AddHours(-24)) == "schedule_24h", "24-hour reminder window includes its boundary");
Check(TaskSchedule.ReminderKind(startUtc, startUtc.AddHours(-1)) == "schedule_1h", "One-hour reminder takes priority over 24-hour window");
Check(TaskSchedule.ReminderKind(startUtc, startUtc.AddMinutes(10)) is null, "No late upcoming reminder during the grace period");
Check(TaskSchedule.ReminderKind(startUtc, startUtc.AddMinutes(30)) == "schedule_overdue", "Overdue reminder begins at grace boundary");
var oldSchedule = new MarketplaceTask { Status = "assigned", ScheduleText = startText };
Check(!TaskSchedule.TravelOpen(oldSchedule, startUtc.AddMinutes(-61)), "Travel remains blocked more than one hour before arrival");
Check(TaskSchedule.TravelOpen(oldSchedule, startUtc.AddHours(-1)), "Travel opens exactly one hour before arrival");
Check(TaskSchedule.TravelOpen(oldSchedule, startUtc.AddHours(1)), "Late assigned job can still start travel without automatic cancellation");
Check(!TaskSchedule.TravelOpen(new MarketplaceTask { Status = "completed", ScheduleText = startText }, startUtc), "Closed work cannot open travel");
Check(!TaskSchedule.TravelOpen(new MarketplaceTask { Status = "assigned", ScheduleText = "To be scheduled" }, startUtc), "Unknown schedule does not invent a travel opening time");
Check(!JobTypes.ValidSchedule("short", startText, null), "Every new short job needs expected finish");
Check(!JobTypes.ValidSchedule("long", "To be scheduled", startUtc.AddHours(2)), "Unknown starts cannot pass schedule validation");
var cancelRequest = new TaskProgressEvent { Status = TaskProgress.CancellationRequested, CreatedAtUtc = startUtc };
Check(!JobCancellation.FollowUpDue(cancelRequest, startUtc.AddHours(24).AddSeconds(-1)), "Cancellation escalation waits for full 24 hours");
Check(JobCancellation.FollowUpDue(cancelRequest, startUtc.AddHours(24)), "Pending cancellation can escalate at 24 hours");
Check(!JobCancellation.FollowUpDue(new TaskProgressEvent { Status = TaskProgress.CancellationDeclined, CreatedAtUtc = startUtc }, startUtc.AddDays(2)), "Decided cancellation does not escalate");
Check(CompletionReminderWorker.Message("long").Contains("remains locked") && !CompletionReminderWorker.Message("long").Contains("already accept"), "Long-job completion reminder matches work lock");
Check(CompletionReminderWorker.Message("multi-day").Contains("remains locked"), "Multi-day completion reminder matches work lock");
Check(CompletionReminderWorker.Message("short").Contains("already accept"), "Short-job reminder permits other work");
Check(ScheduleReminderEmailWorker.StillRelevant("assigned", 2, "schedule_1h", startUtc, startUtc.AddMinutes(-30), 2, true), "Confirmed due schedule email may be sent");
Check(!ScheduleReminderEmailWorker.StillRelevant("completed", 2, "schedule_1h", startUtc, startUtc.AddMinutes(-30), 2, true), "Completed work skips queued reminders");
Check(!ScheduleReminderEmailWorker.StillRelevant("assigned", 2, "schedule_1h", startUtc, startUtc.AddMinutes(-30), 3, true), "Reschedule invalidates old queued reminder");
Check(!ScheduleReminderEmailWorker.StillRelevant("assigned", 2, "schedule_1h", startUtc, startUtc.AddMinutes(-30), 2, false), "Unconfirmed new agreement blocks reminders");
Check(!ScheduleReminderEmailWorker.StillRelevant("assigned", 2, "schedule_24h", startUtc, startUtc.AddMinutes(-30), 2, true), "Missed 24-hour notice is not sent during 1-hour window");
Check(ScheduleReminderEmailWorker.RetryAt(1, startUtc) == startUtc.AddMinutes(2) && ScheduleReminderEmailWorker.RetryAt(12, startUtc) == startUtc.AddHours(1), "Email retry has bounded exponential backoff");
Check(new LoginCodeWaitException(45).RetrySeconds == 45 && !new LoginCodeWaitException(45).RequestLimit, "OTP cooldown carries exact wait independently of email failure");
Check(new LoginCodeWaitException(900, true).RequestLimit, "OTP request limit is classified separately from cooldown");
Check(OtpResendPolicy.DelaySeconds(1) == 10 && OtpResendPolicy.DelaySeconds(2) == 15 && OtpResendPolicy.DelaySeconds(3) == 20 && OtpResendPolicy.DelaySeconds(4) == 25, "OTP resend wait increases 10, 15, 20, 25 seconds");
Check(UserContact.ValidPhone("09123456789") && UserContact.ValidPhone("+63 912 345 6789"), "Required phone accepts local and international contact formats");
Check(!UserContact.ValidPhone(null) && !UserContact.ValidPhone("") && !UserContact.ValidPhone("       ") && !UserContact.ValidPhone("(12) --"), "Required phone rejects missing values and formatting without enough digits");
Check(!UserContact.ValidPhone("call me") && !UserContact.ValidPhone("1234567890123456"), "Required phone rejects text and overlong numbers");
Check(LoginSecurity.ResendCooldown(startUtc, startUtc.AddSeconds(9), 1) == 1 && LoginSecurity.ResendCooldown(startUtc, startUtc.AddSeconds(10), 1) == 0, "First resend opens exactly at ten seconds");
Check(LoginSecurity.ResendCooldown(startUtc, startUtc.AddSeconds(10), 2) == 5, "Second resend still waits until fifteen seconds");
Check(LoginSecurity.ResendCooldown(startUtc, startUtc, 5) == 30 && LoginSecurity.ResendCooldown(startUtc, startUtc.AddSeconds(30), 5) == 0, "Fifth sign-in send uses thirty-second cooldown, not a fifteen-minute wait");
Check(LoginSecurity.ResendCooldown(startUtc, startUtc.AddSeconds(34), 6) == 1 && LoginSecurity.ResendCooldown(startUtc, startUtc.AddSeconds(35), 6) == 0, "Later sign-in resends continue increasing by five seconds");
Check(RegistrationVerification.Cooldown(new RegistrationEmailCode { LastSentUtc = startUtc, SendCount = 3 }, startUtc.AddSeconds(10)) == 10, "Registration uses the same progressive resend policy");
Check(RegistrationVerification.SendWaitSeconds(new RegistrationEmailCode { LastSentUtc = startUtc, SendCount = 5, SendWindowUtc = startUtc }, startUtc.AddSeconds(30)) == 870, "Five-send safety limit remains independent of shorter cooldowns");
Check(PasswordResetSendState.WaitSeconds(new PasswordResetSendState { LastSentUtc = startUtc, WindowUtc = startUtc, SendCount = 2 }, startUtc.AddSeconds(10)) == 5, "Password reset uses a persisted progressive wait");
Check(PasswordResetSendState.Key("Person@Example.test") == PasswordResetSendState.Key("person@example.test"), "Changing email case cannot bypass the reset resend limit");
Check(TaskSchedule.DisplayStatus(oldSchedule, startUtc.AddDays(1)) == "Schedule overdue" && oldSchedule.Status == "assigned", "Overdue is a display label and never automatically cancels or completes work");
Check(TaskSchedule.DisplayStatus(new MarketplaceTask { Status = "in-progress", ScheduleText = startText }, startUtc.AddDays(1)) == "Work in progress", "Started work is not marked as a missed schedule");
var upcomingWork = new tts.Pages.DashboardModel.ScheduledWork(2, "Future", startUtc.AddDays(1).AddHours(8).ToString("yyyy-MM-ddTHH:mm"));
var overdueWork = new tts.Pages.DashboardModel.ScheduledWork(1, "Missed", startText);
Check(tts.Pages.DashboardModel.SelectScheduledWork(new[] { upcomingWork, overdueWork }, startUtc.AddHours(1)) is { Id: 1, Status: "Schedule overdue" }, "Home prioritizes missed work over the next upcoming schedule");
Check(tts.Pages.DashboardModel.SelectScheduledWork(new[] { upcomingWork }, startUtc.AddHours(1)) is { Id: 2, Status: "Scheduled" }, "Home displays the next schedule after overdue work is resolved");
Check(tts.Pages.DashboardModel.SelectScheduledWork(new[] { new tts.Pages.DashboardModel.ScheduledWork(3, "Unset", "To be scheduled") }, startUtc) is { Status: "Schedule needed" }, "Accepted work missing a date stays visible with a clear next step");
Check(new tts.Pages.DashboardModel.ScheduledWork(3, "Accepted", startText).Confirmation == "Work details needed", "Accepted work is visible before agreement setup");
Check(new tts.Pages.DashboardModel.ScheduledWork(3, "Accepted", startText) { HasAgreement = true, ClientConfirmed = true }.Confirmation == "Your confirmation needed", "Home identifies freelancer confirmation as the next step");
Check(new tts.Pages.DashboardModel.ScheduledWork(3, "Accepted", startText) { HasAgreement = true, FreelancerConfirmed = true }.Confirmation == "Waiting for client confirmation", "Home identifies the other participant's pending confirmation");
Check(TaskSchedule.Display(startText).Contains("Nov 25, 2026") && !TaskSchedule.Display(startText).Contains("T09"), "Native dates display as human-readable Philippine time");
Check(JobTypes.ValidSchedule("short", startText, startUtc.AddHours(2), true), "Short job may end later on the same Philippine date");
Check(JobTypes.ValidSchedule("long", startText, startUtc.AddHours(8), true), "Long job may end on the same Philippine date");
Check(!JobTypes.ValidSchedule("short", startText, startUtc.AddDays(1), true), "Same-day job cannot cross into another date");
Check(!JobTypes.ValidSchedule("multi-day", startText, startUtc.AddHours(2), true), "Multi-day job needs a later finish date");
Check(JobTypes.ValidSchedule("multi-day", startText, startUtc.AddDays(2), true), "Multi-day date range is supported");
Check(!JobTypes.ValidSchedule("multi-day", startText, null), "Multi-day post cannot omit its finish date");
Check(!JobTypes.ValidSchedule("long", startText, null, true), "Final agreement requires a finish for all job types");
Check(!JobTypes.ValidSchedule("short", startText, startUtc.AddMinutes(-1), true), "Finish cannot precede start");
Check(!JobTypes.ValidSchedule("multi-day", "To be scheduled", startUtc.AddDays(2)), "Multi-day cannot use an unparseable start");
Check(JobTypes.EndUtc(new DateTime(2026,11,25,9,0,0)) == startUtc, "Schedule conversion uses Philippine time");
Check(JobTypes.Overlaps(startUtc, startUtc.AddDays(2), startUtc.AddHours(6), startUtc.AddHours(8)), "Multi-day period blocks an intersecting job");
Check(!JobTypes.Overlaps(startUtc, startUtc.AddHours(2), startUtc.AddHours(2), startUtc.AddHours(4)), "Back-to-back jobs do not overlap");
Check(!AgreementRules.SameTerms(new WorkAgreement { JobType="short" }, new WorkAgreement { JobType="long" }), "Job type changes require new agreement terms");
Console.WriteLine($"All {checks} job-flow and job-type checks passed.");
foreach (var type in new[] { "short", "long", "multi-day" })
{
    Check(!JobAcceptanceRules.RequiresCompletion(type, "assigned"), $"Scheduled {type} does not lock new acceptance before starting");
    foreach (var status in JobAcceptanceRules.StartedStates)
        Check(JobAcceptanceRules.RequiresCompletion(type, status) == (type != "short"), $"{type} at {status} has the correct new-work restriction");
    Check(!JobAcceptanceRules.RequiresCompletion(type, "completed") && !JobAcceptanceRules.RequiresCompletion(type, "cancelled"), $"Completed or approved-cancelled {type} releases the lock");
}
Check(JobAcceptanceRules.RequiresCompletion("long", "awaiting-confirmation"), "Long job stays locked until client confirmation");
Check(JobAcceptanceRules.RequiresCompletion("multi-day", "disputed", true), "Started multi-day job stays locked when paused/disputed");
Check(!JobAcceptanceRules.RequiresCompletion("multi-day", "disputed", false), "Pre-start dispute does not pretend the job already started");
Check(!JobAcceptanceRules.RequiresCompletion(null, "in-progress"), "Historical unclassified work is not silently inferred as Long Job");
Console.WriteLine($"All {checks} workflow checks passed.");
using (var db = new ApplicationDbContext(new DbContextOptionsBuilder<ApplicationDbContext>()
    .UseMySql("Server=127.0.0.1;Database=unused;User ID=unused",new MySqlServerVersion(new Version(8,0,36))).Options))
{
    var sql = JobAcceptanceRules.BlockingTasks(db,42).ToQueryString();
    var mailEntity = db.Model.FindEntityType(typeof(ScheduleReminderEmail))!;
    Check(mailEntity.GetTableName() == "schedule_reminder_emails" && mailEntity.GetIndexes().Any(index => index.IsUnique && index.Properties.Count == 4), "Reminder outbox has a unique task/user/agreement/window key");
    Check(db.Set<ScheduleReminderEmail>().Where(e => e.Status == "pending" && e.NextAttemptUtc < startUtc).ToQueryString().Contains("schedule_reminder_emails"), "Pending email query translates without a live database");
    Check(tts.Pages.MarketTasksModel.CanAdjustSchedule(new MarketplaceTask { ClientId = 42, Status = "open" }, 42), "Owner can correct a public schedule before acceptance");
    Check(tts.Pages.MarketTasksModel.CanAdjustSchedule(new MarketplaceTask { ClientId = 42, Status = "booking-pending" }, 42), "Owner can correct a pending direct booking schedule");
    Check(!tts.Pages.MarketTasksModel.CanAdjustSchedule(new MarketplaceTask { ClientId = 42, Status = "open" }, 43), "Another account cannot change a pending schedule");
    Check(!tts.Pages.MarketTasksModel.CanAdjustSchedule(new MarketplaceTask { ClientId = 42, Status = "booking-pending" }, 43), "Another account cannot change a direct booking schedule");
    Check(!tts.Pages.MarketTasksModel.CanAdjustSchedule(new MarketplaceTask { ClientId = 42, Status = "assigned" }, 42), "Accepted schedules must use bilateral agreement instead");
    var trackingSql = TaskTracking.VisibleTasks(db.MarketplaceTasks, 3).ToQueryString();
    Check(trackingSql.Contains("awaiting-confirmation") && trackingSql.Contains("completed") && trackingSql.Contains("3"), "Tracking history filter translates to database SQL");
    Check(sql.Contains("awaiting-confirmation") && sql.Contains("multi-day") && sql.Contains("accepted") && sql.Contains("42"), "Database restriction query translates and scopes the accepted freelancer and full completion lifecycle");
    Check(JobAcceptanceRules.BlockingTasks(db,42,7).ToQueryString().Contains("7"), "Current job can be excluded when continuing its own progress");
}
Console.WriteLine($"All {checks} workflow and restriction checks passed. No live database writes.");
