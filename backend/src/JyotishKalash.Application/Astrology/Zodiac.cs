using JyotishKalash.Domain.Astrology;

namespace JyotishKalash.Application.Astrology;

/// <summary>Fixed Jyotish facts (sign lords, nakshatra lords). Pure lookups, no ephemeris.</summary>
public static class Zodiac
{
    private static readonly Planet[] SignLords =
    [
        Planet.Mars, Planet.Venus, Planet.Mercury, Planet.Moon, Planet.Sun, Planet.Mercury,
        Planet.Venus, Planet.Mars, Planet.Jupiter, Planet.Saturn, Planet.Saturn, Planet.Jupiter,
    ];

    private static readonly Planet[] VimshottariOrder =
    [
        Planet.Ketu, Planet.Venus, Planet.Sun, Planet.Moon, Planet.Mars, Planet.Rahu, Planet.Jupiter, Planet.Saturn, Planet.Mercury,
    ];

    public static Planet LordOf(ZodiacSign sign) => SignLords[(int)sign];

    public static Planet LordOf(Nakshatra nakshatra) => VimshottariOrder[(int)nakshatra % 9];

    /// <summary>House (1–12) of <paramref name="sign"/> counted from <paramref name="from"/>, inclusive.</summary>
    public static int HouseFrom(ZodiacSign from, ZodiacSign sign) => (((int)sign - (int)from + 12) % 12) + 1;

    /// <summary>Sign <paramref name="house"/> places from <paramref name="first"/> (house 1 = first).</summary>
    public static ZodiacSign SignOfHouse(ZodiacSign first, int house) => (ZodiacSign)(((int)first + house - 1) % 12);

    /// <summary>Nakshatra and pada for a sidereal longitude.</summary>
    public static (Nakshatra Nakshatra, int Pada) NakshatraAt(double longitude)
    {
        var normalized = ((longitude % 360) + 360) % 360;
        var quarter = (int)Math.Floor(normalized / (360.0 / 108));
        return ((Nakshatra)(quarter / 4 % 27), (quarter % 4) + 1);
    }
}
