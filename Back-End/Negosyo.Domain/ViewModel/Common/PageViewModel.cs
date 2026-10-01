namespace Negosyo.Domain.ViewModel;

public class PageViewModel<T>
{
    public List<T> Items { get; set; } = [];
    public int Page { get; set; }
    public int PageSize { get; set; }
    public bool HasMore { get; set; }
}
