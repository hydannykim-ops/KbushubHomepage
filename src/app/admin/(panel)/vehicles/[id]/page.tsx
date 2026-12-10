import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminDeleteButton } from "@/components/admin/delete-button";
import { VehicleForm } from "@/components/admin/editors";
import { VehicleStatusButton } from "@/components/admin/vehicle-status-button";
import { getRepository } from "@/lib/data/repository";
import { internalProfit, formatMoney } from "@/lib/domain/money";
import { AdminPhotoAppender } from "@/components/admin/photo-groups";
import { formPhotoCategory, photoTabForCategory } from "@/lib/domain/photo-categories";
import { photoCategoryList, photoLabel, photoTabLabel, statusLabel } from "@/lib/labels";
import type { PhotoCategory } from "@/lib/domain/types";

const PARTIAL_TAB: Record<string, string> = {
  exterior: "외부",
  interior: "내부",
  other: "기타",
  registration: "등록증",
};

function storedPhotoCaption(category: PhotoCategory, altEn: string): string {
  if (category === "defect" || category === "other" || category === "registration") {
    return photoTabLabel(photoTabForCategory(category, altEn), "ko");
  }
  return photoLabel(category, "ko");
}

export default async function EditVehiclePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ photos?: string; tab?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const vehicle = await getRepository().getAdminVehicle(decodeURIComponent(id));
  if (!vehicle) notFound();
  const profit = internalProfit(vehicle.internal);
  const realPhotos = vehicle.photos.filter((photo) => !photo.placeholder);
  const placeholders = vehicle.photos.filter((photo) => photo.placeholder);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">{vehicle.stockNo}</h1>
          <p className="mt-1 text-sm text-muted">
            {vehicle.maker} {vehicle.model} · {statusLabel(vehicle.status, "ko")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/admin/vehicles" className="rounded-md border border-line px-3 py-2 text-sm font-semibold">
            목록
          </Link>
          {vehicle.status !== "available" ? (
            <VehicleStatusButton
              vehicleId={vehicle.id}
              status="available"
              label="판매 중으로"
              className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
            />
          ) : null}
          {vehicle.status !== "hidden" ? <VehicleStatusButton vehicleId={vehicle.id} status="hidden" label="비공개" /> : null}
          <AdminDeleteButton
            action={`/api/admin/vehicles/${vehicle.id}`}
            confirmMessage={`${vehicle.stockNo} 매물을 삭제할까요? 사진도 함께 삭제되며 되돌릴 수 없습니다.`}
            redirectTo="/admin/vehicles"
            className="rounded-md border border-[#f1c4c8] px-3 py-2 text-sm font-semibold text-[#9f1239] hover:bg-[#fff1f2] disabled:opacity-60"
          />
        </div>
      </div>
      {vehicle.listingSource === "dealer" ? (
        <p className="text-sm">
          판매 사업자 등록 · {vehicle.sellerCompany ?? "상호 없음"} · {vehicle.sellerName ?? "이름 없음"} · {vehicle.sellerEmail ?? "이메일 없음"}
          {vehicle.status === "review" ? " · 검토 중이라 공개 목록에 없습니다." : ""}
        </p>
      ) : null}
      <p className="text-sm">
        손익:{" "}
        {profit.status === "amount"
          ? formatMoney(profit.amount, profit.currency, "ko")
          : profit.reason === "currency"
            ? "통화가 달라 계산하지 않습니다."
            : "금액이 비어 있어 계산하지 않습니다."}
        {vehicle.internal.vatReceiptAmount != null
          ? ` · 부가세 영수증 ${vehicle.internal.vatReceiptAmount.toLocaleString("ko-KR")}`
          : ""}
      </p>
      {query.photos === "partial" ? (
        <p className="rounded-md border border-[#f1c4c8] bg-[#fff1f2] px-3 py-2 text-sm text-[#9f1239]">
          매물은 저장됐습니다. {PARTIAL_TAB[query.tab ?? ""] ?? "일부"} 사진은 저장되지 않았습니다. 그 칸만 다시 올려 주세요.
        </p>
      ) : null}
      <div className="rounded-lg border border-line bg-white p-4">
        <VehicleForm vehicle={vehicle} />
      </div>

      <section className="rounded-lg border border-line bg-white p-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-bold">사진</h2>
            <p className="mt-1 text-sm text-muted">
              판매자·관리자가 올린 파일을 여기서 확인합니다. 검토 중 매물도 관리자 로그인 상태로 볼 수 있습니다.
            </p>
          </div>
          <p className="text-sm tabular-nums text-muted">
            실사진 {realPhotos.length} · 플레이스홀더 {placeholders.length}
          </p>
        </div>

        {realPhotos.length ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {realPhotos.map((photo) => (
              <figure key={photo.id} className="overflow-hidden border border-line bg-[#f3f5f8]">
                <a href={`/api/media/photo/${photo.id}?w=1600`} target="_blank" rel="noreferrer" className="block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/media/photo/${photo.id}?w=640`}
                    alt={photo.altKo || photo.altEn.replace("[[kbus-registration]]", "").trim() || photoLabel(photo.category, "ko")}
                    className="aspect-[4/3] w-full object-cover"
                    loading="lazy"
                    decoding="async"
                  />
                </a>
                <figcaption className="flex items-center justify-between gap-2 border-t border-line bg-white px-3 py-2 text-xs">
                  <span className="font-semibold text-ink">
                    {storedPhotoCaption(photo.category, photo.altEn)}
                    {photo.isCover ? " · 대표" : ""}
                  </span>
                  <a href={`/api/media/photo/${photo.id}?w=1600`} target="_blank" rel="noreferrer" className="text-primary">
                    원본
                  </a>
                </figcaption>
              </figure>
            ))}
          </div>
        ) : (
          <p className="mt-4 rounded-md border border-dashed border-line px-3 py-8 text-center text-sm text-muted">
            아직 업로드된 실사진이 없습니다.
          </p>
        )}

        <AdminPhotoAppender vehicleId={vehicle.id} existingCount={vehicle.photos.length} />

        <div className="mt-4 grid gap-3">
          {vehicle.photos.map((photo) => (
            <form
              key={photo.id}
              action={`/api/admin/vehicles/${vehicle.id}/photos`}
              method="post"
              className="grid items-center gap-2 rounded-md border border-line p-3 md:grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,1fr)_auto_auto_auto]"
            >
              <input type="hidden" name="photoId" value={photo.id} />
              <input type="hidden" name="update" value="1" />
              {photo.placeholder ? (
                <div className="flex aspect-square items-center justify-center bg-[#eef1f5] text-[10px] text-muted">없음</div>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/media/photo/${photo.id}?w=320`}
                  alt=""
                  className="aspect-square w-full object-cover"
                  loading="lazy"
                  decoding="async"
                />
              )}
              <select name="category" defaultValue={formPhotoCategory(photo.category, photo.altEn)} className="rounded-md border border-line px-2 py-1 text-sm">
                {photoCategoryList.map((category) => (
                  <option key={category} value={category}>
                    {photoLabel(category, "ko")}
                  </option>
                ))}
              </select>
              <input name="sortOrder" defaultValue={photo.sortOrder} className="rounded-md border border-line px-2 py-1 text-sm" />
              <label className="text-sm">
                <input type="checkbox" name="isCover" value="1" defaultChecked={photo.isCover} /> 대표
              </label>
              <button className="rounded-md border border-line px-2 py-1 text-sm">순서 저장</button>
              <button formAction={`/api/admin/vehicles/${vehicle.id}/photos`} name="delete" value="1" className="text-sm text-[#9f1239]">
                삭제
              </button>
            </form>
          ))}
        </div>
      </section>
    </div>
  );
}
