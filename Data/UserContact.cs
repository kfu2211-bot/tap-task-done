namespace tts.Data;

public sealed class UserContact
{
    public static bool ValidPhone(string? value) => value is { Length: >= 7 and <= 25 } &&
        value.Count(char.IsAsciiDigit) is >= 7 and <= 15 &&
        System.Text.RegularExpressions.Regex.IsMatch(value, @"^\+?[0-9 ()-]{7,24}$");
    public int UserId { get; set; }
    public string PhoneNumber { get; set; } = "";
    public bool ShareWithAssignedUser { get; set; }
}
