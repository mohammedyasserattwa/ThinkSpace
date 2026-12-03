import Image from "next/image";

export const Logo = ({logoWidth = 100}) => {
    return (
        <div className="hidden md:flex items-center gap-x-2">
            <Image
                src="/logo.svg"
                alt="ThinkSpace"
                width={logoWidth}
                height={40}
                className = "dark:hidden"
            />
            <Image
                src="/logo_dark.PNG"
                alt="ThinkSpace"
                width={logoWidth}
                height={40}
                className = "hidden dark:block"
            />
        </div>
    )
}
