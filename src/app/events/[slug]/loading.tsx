import PackagesFooter from "@/app/packages/packages-footer";
import PackagesHeader from "@/app/packages/packages-header";

export default function EventLoading() {
  return (
    <div className="flex min-h-screen flex-col bg-[#FAF6F0] text-[#2d2426]">
      <PackagesHeader />
      <main className="flex-1 bg-[#FBF7F2]">
        <div className="mx-auto w-full max-w-3xl animate-pulse px-5 pb-14 pt-10 sm:px-8 sm:pb-20 sm:pt-14">
          <div className="flex flex-col items-center">
            <div className="h-7 w-44 rounded-full bg-[#440D10]/10" />
            <div className="mt-5 h-10 w-[85%] max-w-xl rounded-lg bg-[#440D10]/10 sm:h-12" />
            <div className="mt-3 h-10 w-[70%] max-w-lg rounded-lg bg-[#440D10]/[0.07] sm:h-12" />
            <div className="mt-5 h-4 w-full max-w-xl rounded bg-[#440D10]/[0.06]" />
            <div className="mt-2 h-4 w-[80%] max-w-lg rounded bg-[#440D10]/[0.06]" />
          </div>

          <div className="mt-9 rounded-[28px] border border-[#eadfd5] bg-white p-5 shadow-[0_18px_50px_rgba(68,13,16,0.07)] sm:p-8">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="h-24 rounded-2xl bg-[#FAF6F0]" />
              <div className="h-24 rounded-2xl bg-[#FAF6F0]" />
            </div>
            <div className="mt-4 h-20 rounded-2xl bg-[#FBF4E6]" />
            <div className="mt-6 border-t border-[#f0e7df] pt-6">
              <div className="mx-auto h-[52px] w-full rounded-full bg-[#440D10]/15 sm:w-[290px]" />
              <div className="mx-auto mt-4 h-4 w-48 rounded bg-[#440D10]/[0.06]" />
            </div>
          </div>

          <div className="mt-6 h-20 rounded-2xl bg-[#440D10]/[0.05]" />
        </div>
      </main>
      <PackagesFooter />
    </div>
  );
}
