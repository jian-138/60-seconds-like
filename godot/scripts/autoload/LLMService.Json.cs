using System.Text.Json;
using System.Text.RegularExpressions;

namespace DeepSea.Autoload;

public partial class LLMService
{
    private static JsonElement? ParseJsonContent(string content)
    {
        var trimmed = content.Trim();
        var fencedMatch = Regex.Match(content, "```(?:json)?\\s*([\\s\\S]*?)```", RegexOptions.IgnoreCase);
        var fenced = fencedMatch.Success ? fencedMatch.Groups[1].Value.Trim() : null;
        var extracted = ExtractBalancedJsonSnippets(trimmed);
        var candidates = new List<string>();
        if (!string.IsNullOrWhiteSpace(trimmed)) candidates.Add(trimmed);
        if (!string.IsNullOrWhiteSpace(fenced)) candidates.Add(fenced);
        candidates.AddRange(extracted);

        foreach (var candidate in candidates.Distinct())
        {
            var parsed = TryParseJsonCandidate(candidate);
            if (parsed.HasValue) return parsed;
        }

        return null;
    }

    private static JsonElement? TryParseJsonCandidate(string candidate)
    {
        var normalized = NormalizeJsonLikeText(candidate);
        if (string.IsNullOrWhiteSpace(normalized)) return null;

        var variants = new[] { normalized, Regex.Replace(normalized, ",\\s*([}\\]])", "$1") };
        foreach (var variant in variants)
        {
            try { using var doc = JsonDocument.Parse(variant); return doc.RootElement.Clone(); }
            catch { continue; }
        }

        return null;
    }

    private static string NormalizeJsonLikeText(string value) => value
        .Replace('“', '"').Replace('”', '"').Replace('‘', '\'').Replace('’', '\'').Replace(" ", " ").Trim();

    private static List<string> ExtractBalancedJsonSnippets(string content)
    {
        var snippets = new List<string>();
        var stack = new Stack<char>();
        var startIndex = -1;
        var inString = false;
        var quoteChar = '\0';
        var escaped = false;

        for (var i = 0; i < content.Length; i++)
        {
            var ch = content[i];
            if (inString)
            {
                if (escaped) { escaped = false; continue; }
                if (ch == '\\') { escaped = true; continue; }
                if (ch == quoteChar) { inString = false; quoteChar = '\0'; }
                continue;
            }

            if (ch == '"' || ch == '\'') { inString = true; quoteChar = ch; continue; }
            if (ch == '{' || ch == '[') { if (stack.Count == 0) startIndex = i; stack.Push(ch); continue; }
            if (ch == '}' || ch == ']')
            {
                var expected = ch == '}' ? '{' : '[';
                if (stack.Count == 0 || stack.Peek() != expected) { stack.Clear(); startIndex = -1; continue; }
                stack.Pop();
                if (stack.Count == 0 && startIndex >= 0) { snippets.Add(content[startIndex..(i + 1)].Trim()); startIndex = -1; }
            }
        }

        return snippets.OrderByDescending(s => s.Length).ToList();
    }

    private static JsonElement UnwrapGeneratedEventPayload(JsonElement payload)
    {
        if (payload.ValueKind != JsonValueKind.Object) return payload;

        foreach (var key in new[] { "event", "dayEvent", "generatedEvent" })
            if (TryGetProperty(payload, key, out var d) && d.ValueKind == JsonValueKind.Object)
                return UnwrapGeneratedEventPayload(d);

        foreach (var key in new[] { "data", "payload", "result" })
        {
            if (TryGetProperty(payload, key, out var c) && c.ValueKind == JsonValueKind.Object)
            {
                foreach (var nk in new[] { "event", "dayEvent", "generatedEvent" })
                    if (TryGetProperty(c, nk, out var n) && n.ValueKind == JsonValueKind.Object)
                        return UnwrapGeneratedEventPayload(n);
            }
        }

        return payload;
    }

    private static JsonElement GetElement(JsonElement parent, string propertyName) =>
        TryGetProperty(parent, propertyName, out var value) ? value : default;

    private static bool TryGetProperty(JsonElement parent, string propertyName, out JsonElement value)
    {
        value = default;
        if (parent.ValueKind != JsonValueKind.Object) return false;

        if (parent.TryGetProperty(propertyName, out value)) return true;

        var snakeCase = Regex.Replace(propertyName, "([a-z0-9])([A-Z])", "$1_$2").ToLowerInvariant();
        return parent.TryGetProperty(snakeCase, out value);
    }

    private static string? SummarizeText(string? value, int maxLength = 180)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        var normalized = Regex.Replace(value, "\\s+", " ").Trim();
        return normalized.Length > maxLength ? $"{normalized[..maxLength]}..." : normalized;
    }
}
