import type { SVGAttributes } from 'react';

export default function AppLogoIcon(props: SVGAttributes<SVGElement>) {
    return (
        <svg {...props} viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
            <path
                fillRule="evenodd"
                clipRule="evenodd"
                d="M9 10H39A6 6 0 0 1 45 16V34A6 6 0 0 1 39 40H9A6 6 0 0 1 3 34V16A6 6 0 0 1 9 10ZM10 22H38A1.5 1.5 0 0 1 38 25H10A1.5 1.5 0 0 1 10 22ZM38.5 32.5A2.75 2.75 0 1 1 33 32.5A2.75 2.75 0 1 1 38.5 32.5Z"
            />
        </svg>
    );
}
