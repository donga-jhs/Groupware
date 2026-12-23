/* 화면마다 「이 화면이 무엇으로 만들어졌는지」 한 줄.
   납품 때 라이선스를 묻는 자리가 반드시 있어서, 화면을 보면서 바로 답할 수 있게 둔다.
   쓰는 법:  <Oss items={[["FullCalendar", "6.1.15", "MIT"]]} /> */
export default function Oss({ items, extra }) {
  return (
    <div className="oss">
      <b>쓴 오픈소스</b>
      <ul>
        {items.map(([name, ver, lic, note]) => (
          <li key={name}>
            <i>{name}</i>
            {ver && <em>{ver}</em>}
            <span>{lic}</span>
            {note && <small>{note}</small>}
          </li>
        ))}
      </ul>
      {extra && <p>{extra}</p>}
    </div>
  );
}
