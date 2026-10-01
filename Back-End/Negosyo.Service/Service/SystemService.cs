namespace Negosyo.Service.Service;

public class SystemService : ISystemService
{
    private readonly IUnitOfWork _unitOfWork;

    public SystemService(IUnitOfWork unitOfWork)
    {
        _unitOfWork = unitOfWork;
    }

    public async Task<bool> IsHealthyAsync()
    {
        return await _unitOfWork.CanConnectAsync();
    }
}
