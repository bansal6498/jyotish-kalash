using System.Text.RegularExpressions;

namespace JyotishKalash.Application.Common;

public static partial class PhoneNumbers
{
    /// <summary>
    /// Normalises an Indian mobile number (10 digits, optionally prefixed with 0, 91 or +91, spaces/dashes allowed)
    /// to E.164 (+91XXXXXXXXXX). Returns null if it is not a valid Indian mobile number.
    /// </summary>
    public static string? NormaliseIndianMobile(string? input)
    {
        if (string.IsNullOrWhiteSpace(input))
        {
            return null;
        }

        var digits = NonDigits().Replace(input, string.Empty);
        if (digits.Length == 12 && digits.StartsWith("91", StringComparison.Ordinal))
        {
            digits = digits[2..];
        }
        else if (digits.Length == 11 && digits[0] == '0')
        {
            digits = digits[1..];
        }

        return IndianMobile().IsMatch(digits) ? "+91" + digits : null;
    }

    [GeneratedRegex(@"[^\d]")]
    private static partial Regex NonDigits();

    [GeneratedRegex(@"^[6-9]\d{9}$")]
    private static partial Regex IndianMobile();
}
