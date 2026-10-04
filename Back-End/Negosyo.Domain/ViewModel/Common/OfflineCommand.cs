using System.Text.Json;
namespace Negosyo.Domain.ViewModel;
public class OfflineCommand
{
    public string Key { get; set; } = "";
    public int BusinessId { get; set; }
    public string Kind { get; set; } = "";
    public int? EntityId { get; set; }
    public JsonElement Data { get; set; }
    public JsonElement Expected { get; set; }
}
public class OfflineResult
{
    public int? CustomerId { get; set; }
    public Dictionary<string, int> EntryIds { get; set; } = [];
}
