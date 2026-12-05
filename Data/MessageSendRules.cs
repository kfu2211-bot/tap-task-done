using System.Text;
using System.Text.RegularExpressions;

namespace tts.Data;

public static class MessageSendRules
{
    public const int CooldownSeconds = 2;
    public const int PerMinute = 12;
    public static string Canonical(string value) => Regex.Replace(value.Normalize(NormalizationForm.FormKC), @"\s+", " ").Trim();
    public static string? Rejection(IEnumerable<MarketplaceMessage> recent, string body, long conversation, DateTime now)
    {
        var sent = recent.Where(m => m.CreatedAt <= now).OrderByDescending(m => m.CreatedAt).ToArray();
        if (sent.Any(m => m.ConversationId == conversation && m.CreatedAt >= now.AddMinutes(-2) &&
            string.Equals(Canonical(m.Body), Canonical(body), StringComparison.OrdinalIgnoreCase)))
            return "That message was already sent. Wait before sending the same message again.";
        if (sent.FirstOrDefault()?.CreatedAt > now.AddSeconds(-CooldownSeconds))
            return "Please wait 2 seconds before sending another message.";
        if (sent.Count(m => m.CreatedAt > now.AddMinutes(-1)) >= PerMinute)
            return "You are sending messages too quickly. Please wait a minute and try again.";
        return null;
    }
}
