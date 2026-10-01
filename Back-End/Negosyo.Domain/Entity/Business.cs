namespace Negosyo.Domain.Entity;

public class Business
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public string OwnerName { get; set; } = "";
    public string Categories { get; set; } = "Supplies,Transport,Utilities,Rent,Other";
}
