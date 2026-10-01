namespace Negosyo.Service.Abstract;

public interface ISystemService
{
    Task<bool> IsHealthyAsync();
}
